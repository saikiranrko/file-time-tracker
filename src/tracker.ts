/**
 * TimeTracker - Core tracking engine
 * Tracks time spent on each file with idle detection
 */
import * as vscode from 'vscode';
import * as path from 'path';

export interface FileTimeEntry {
    filePath: string;
    fileName: string;
    totalSeconds: number;
    lastActive: number; // timestamp
    sessions: SessionEntry[];
}

export interface SessionEntry {
    date: string; // YYYY-MM-DD
    seconds: number;
}

export interface TrackingData {
    version: number;
    files: { [filePath: string]: FileTimeEntry };
}

export class TimeTracker {
    private data: TrackingData;
    private currentFile: string | null = null;
    private lastTickTime: number = 0;
    private tickInterval: NodeJS.Timeout | null = null;
    private isIdle: boolean = false;
    private lastActivityTime: number = Date.now();
    private context: vscode.ExtensionContext;

    private _onDidUpdateTime = new vscode.EventEmitter<FileTimeEntry | null>();
    public readonly onDidUpdateTime = this._onDidUpdateTime.event;

    constructor(context: vscode.ExtensionContext) {
        this.context = context;
        this.data = this.loadData();
    }

    private loadData(): TrackingData {
        const saved = this.context.globalState.get<TrackingData>('fileTimeTrackerData');
        if (saved && saved.version === 1) {
            return saved;
        }
        return { version: 1, files: {} };
    }

    private async saveData(): Promise<void> {
        await this.context.globalState.update('fileTimeTrackerData', this.data);
    }

    public start(): void {
        // Tick every second
        this.tickInterval = setInterval(() => this.tick(), 1000);
        this.lastTickTime = Date.now();

        // Set current file
        if (vscode.window.activeTextEditor) {
            this.setCurrentFile(vscode.window.activeTextEditor.document.uri);
        }
    }

    public stop(): void {
        if (this.tickInterval) {
            clearInterval(this.tickInterval);
            this.tickInterval = null;
        }
        this.flushCurrentTime();
        this.saveData();
    }

    public setCurrentFile(uri: vscode.Uri | undefined): void {
        if (!uri || uri.scheme !== 'file') {
            this.currentFile = null;
            this._onDidUpdateTime.fire(null);
            return;
        }

        const config = vscode.workspace.getConfiguration('fileTimeTracker');
        const trackUntitled = config.get<boolean>('trackUntitled', false);

        if (!trackUntitled && uri.fsPath.includes('Untitled')) {
            this.currentFile = null;
            this._onDidUpdateTime.fire(null);
            return;
        }

        // Flush time for previous file before switching
        this.flushCurrentTime();

        this.currentFile = uri.fsPath;
        this.lastTickTime = Date.now();
        this.lastActivityTime = Date.now();
        this.isIdle = false;

        // Initialize file entry if needed
        if (!this.data.files[this.currentFile]) {
            this.data.files[this.currentFile] = {
                filePath: this.currentFile,
                fileName: path.basename(this.currentFile),
                totalSeconds: 0,
                lastActive: Date.now(),
                sessions: []
            };
        }

        this._onDidUpdateTime.fire(this.data.files[this.currentFile]);
    }

    public recordActivity(): void {
        this.lastActivityTime = Date.now();
        if (this.isIdle) {
            this.isIdle = false;
            this.lastTickTime = Date.now(); // Reset tick time when coming back from idle
        }
    }

    private tick(): void {
        if (!this.currentFile || this.isIdle) {
            return;
        }

        const config = vscode.workspace.getConfiguration('fileTimeTracker');
        const idleTimeout = config.get<number>('idleTimeout', 120) * 1000;

        // Check for idle
        const timeSinceActivity = Date.now() - this.lastActivityTime;
        if (timeSinceActivity > idleTimeout) {
            this.isIdle = true;
            this.flushCurrentTime();
            return;
        }

        const now = Date.now();
        const elapsed = Math.floor((now - this.lastTickTime) / 1000);
        this.lastTickTime = now;

        if (elapsed > 0 && elapsed < 5) { // Guard against huge jumps (e.g., sleep)
            this.addTime(this.currentFile, elapsed);
        }
    }

    private addTime(filePath: string, seconds: number): void {
        const entry = this.data.files[filePath];
        if (!entry) { return; }

        entry.totalSeconds += seconds;
        entry.lastActive = Date.now();

        // Update today's session
        const today = new Date().toISOString().split('T')[0];
        let todaySession = entry.sessions.find(s => s.date === today);
        if (!todaySession) {
            todaySession = { date: today, seconds: 0 };
            entry.sessions.push(todaySession);
        }
        todaySession.seconds += seconds;

        // Save periodically (every 30 seconds)
        if (entry.totalSeconds % 30 === 0) {
            this.saveData();
        }

        this._onDidUpdateTime.fire(entry);
    }

    private flushCurrentTime(): void {
        // Force save current state
        this.saveData();
    }

    public getCurrentFileEntry(): FileTimeEntry | null {
        if (!this.currentFile || !this.data.files[this.currentFile]) {
            return null;
        }
        return this.data.files[this.currentFile];
    }

    public getAllEntries(): FileTimeEntry[] {
        return Object.values(this.data.files).sort((a, b) => b.totalSeconds - a.totalSeconds);
    }

    public getTodayEntries(): FileTimeEntry[] {
        const today = new Date().toISOString().split('T')[0];
        return this.getAllEntries()
            .filter(entry => entry.sessions.some(s => s.date === today))
            .map(entry => {
                const todaySession = entry.sessions.find(s => s.date === today);
                return {
                    ...entry,
                    totalSeconds: todaySession?.seconds || 0
                };
            })
            .sort((a, b) => b.totalSeconds - a.totalSeconds);
    }

    public getTotalTimeToday(): number {
        const today = new Date().toISOString().split('T')[0];
        let total = 0;
        for (const entry of Object.values(this.data.files)) {
            const todaySession = entry.sessions.find(s => s.date === today);
            if (todaySession) {
                total += todaySession.seconds;
            }
        }
        return total;
    }

    public getTotalTimeAllTime(): number {
        let total = 0;
        for (const entry of Object.values(this.data.files)) {
            total += entry.totalSeconds;
        }
        return total;
    }

    public resetAll(): void {
        this.data = { version: 1, files: {} };
        this.saveData();
        this._onDidUpdateTime.fire(null);
    }

    public resetFile(filePath: string): void {
        delete this.data.files[filePath];
        this.saveData();
        this._onDidUpdateTime.fire(null);
    }

    public exportData(): TrackingData {
        return JSON.parse(JSON.stringify(this.data));
    }

    public getWeeklyData(): { date: string; seconds: number }[] {
        const days: { [date: string]: number } = {};
        const today = new Date();

        // Initialize last 7 days
        for (let i = 6; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(d.getDate() - i);
            const key = d.toISOString().split('T')[0];
            days[key] = 0;
        }

        // Sum sessions
        for (const entry of Object.values(this.data.files)) {
            for (const session of entry.sessions) {
                if (days[session.date] !== undefined) {
                    days[session.date] += session.seconds;
                }
            }
        }

        return Object.entries(days).map(([date, seconds]) => ({ date, seconds }));
    }

    public getFileTypeBreakdown(): { extension: string; seconds: number }[] {
        const extMap: { [ext: string]: number } = {};

        for (const entry of Object.values(this.data.files)) {
            const ext = path.extname(entry.filePath) || 'no extension';
            extMap[ext] = (extMap[ext] || 0) + entry.totalSeconds;
        }

        return Object.entries(extMap)
            .map(([extension, seconds]) => ({ extension, seconds }))
            .sort((a, b) => b.seconds - a.seconds);
    }
}
