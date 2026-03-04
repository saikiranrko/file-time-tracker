/**
 * DashboardPanel - Beautiful webview dashboard for time tracking data
 */
import * as vscode from 'vscode';
import { TimeTracker, FileTimeEntry } from './tracker';

export class DashboardViewProvider implements vscode.WebviewViewProvider {
    public static readonly viewType = 'fileTimeTracker.dashboardView';
    private _view?: vscode.WebviewView;
    private tracker: TimeTracker;
    private updateTimer?: NodeJS.Timeout;

    constructor(
        private readonly _extensionUri: vscode.Uri,
        tracker: TimeTracker
    ) {
        this.tracker = tracker;
    }

    public resolveWebviewView(
        webviewView: vscode.WebviewView,
        _context: vscode.WebviewViewResolveContext,
        _token: vscode.CancellationToken
    ): void {
        this._view = webviewView;

        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [this._extensionUri]
        };

        webviewView.webview.html = this.getHtmlForWebview();

        // Handle messages from webview
        webviewView.webview.onDidReceiveMessage(message => {
            switch (message.command) {
                case 'refresh':
                    this.updateDashboard();
                    break;
                case 'openFile':
                    const uri = vscode.Uri.file(message.filePath);
                    vscode.window.showTextDocument(uri);
                    break;
                case 'resetFile':
                    this.tracker.resetFile(message.filePath);
                    this.updateDashboard();
                    break;
            }
        });

        // Auto-refresh every 5 seconds when visible
        webviewView.onDidChangeVisibility(() => {
            if (webviewView.visible) {
                this.startAutoRefresh();
            } else {
                this.stopAutoRefresh();
            }
        });

        if (webviewView.visible) {
            this.startAutoRefresh();
        }

        this.updateDashboard();
    }

    private startAutoRefresh(): void {
        this.stopAutoRefresh();
        this.updateTimer = setInterval(() => this.updateDashboard(), 5000);
    }

    private stopAutoRefresh(): void {
        if (this.updateTimer) {
            clearInterval(this.updateTimer);
            this.updateTimer = undefined;
        }
    }

    public updateDashboard(): void {
        if (!this._view) { return; }

        const allEntries = this.tracker.getAllEntries();
        const todayEntries = this.tracker.getTodayEntries();
        const weeklyData = this.tracker.getWeeklyData();
        const fileTypes = this.tracker.getFileTypeBreakdown();
        const totalToday = this.tracker.getTotalTimeToday();
        const totalAllTime = this.tracker.getTotalTimeAllTime();

        this._view.webview.postMessage({
            command: 'updateData',
            data: {
                allEntries: allEntries.slice(0, 50),
                todayEntries: todayEntries.slice(0, 20),
                weeklyData,
                fileTypes: fileTypes.slice(0, 10),
                totalToday,
                totalAllTime,
                fileCount: allEntries.length
            }
        });
    }

    private getHtmlForWebview(): string {
        return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>File Time Tracker</title>
    <style>
        :root {
            --bg-primary: var(--vscode-editor-background);
            --bg-secondary: var(--vscode-sideBar-background);
            --bg-card: var(--vscode-editorWidget-background, #1e1e2e);
            --text-primary: var(--vscode-editor-foreground);
            --text-secondary: var(--vscode-descriptionForeground);
            --accent: var(--vscode-textLink-foreground, #7c3aed);
            --accent-hover: var(--vscode-textLink-activeForeground, #6d28d9);
            --border: var(--vscode-widget-border, rgba(255,255,255,0.1));
            --success: #10b981;
            --warning: #f59e0b;
            --gradient-1: #7c3aed;
            --gradient-2: #2563eb;
            --gradient-3: #06b6d4;
        }

        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            font-family: var(--vscode-font-family, 'Segoe UI', system-ui, sans-serif);
            font-size: var(--vscode-font-size, 13px);
            color: var(--text-primary);
            background: var(--bg-primary);
            padding: 12px;
            overflow-x: hidden;
        }

        .dashboard {
            display: flex;
            flex-direction: column;
            gap: 14px;
        }

        /* Header */
        .header {
            text-align: center;
            padding: 16px 0 8px;
        }

        .header h1 {
            font-size: 15px;
            font-weight: 700;
            background: linear-gradient(135deg, var(--gradient-1), var(--gradient-2), var(--gradient-3));
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
            letter-spacing: 0.5px;
        }

        .header .subtitle {
            font-size: 11px;
            color: var(--text-secondary);
            margin-top: 4px;
        }

        /* Stats Cards */
        .stats-grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 8px;
        }

        .stat-card {
            background: var(--bg-card);
            border: 1px solid var(--border);
            border-radius: 10px;
            padding: 12px;
            text-align: center;
            transition: transform 0.2s ease, box-shadow 0.2s ease;
            position: relative;
            overflow: hidden;
        }

        .stat-card::before {
            content: '';
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            height: 3px;
            border-radius: 10px 10px 0 0;
        }

        .stat-card.today::before {
            background: linear-gradient(90deg, var(--gradient-1), var(--gradient-2));
        }

        .stat-card.total::before {
            background: linear-gradient(90deg, var(--gradient-2), var(--gradient-3));
        }

        .stat-card.files::before {
            background: linear-gradient(90deg, var(--success), var(--gradient-3));
        }

        .stat-card.streak::before {
            background: linear-gradient(90deg, var(--warning), #ef4444);
        }

        .stat-card:hover {
            transform: translateY(-1px);
            box-shadow: 0 4px 12px rgba(0,0,0,0.2);
        }

        .stat-value {
            font-size: 20px;
            font-weight: 800;
            letter-spacing: -0.5px;
            margin-top: 4px;
        }

        .stat-card.today .stat-value {
            background: linear-gradient(135deg, var(--gradient-1), var(--gradient-2));
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
        }

        .stat-card.total .stat-value {
            background: linear-gradient(135deg, var(--gradient-2), var(--gradient-3));
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
        }

        .stat-card.files .stat-value {
            color: var(--success);
        }

        .stat-card.streak .stat-value {
            color: var(--warning);
        }

        .stat-label {
            font-size: 10px;
            color: var(--text-secondary);
            text-transform: uppercase;
            letter-spacing: 1px;
            font-weight: 600;
        }

        /* Tabs */
        .tabs {
            display: flex;
            gap: 2px;
            background: var(--bg-card);
            border-radius: 8px;
            padding: 3px;
            border: 1px solid var(--border);
        }

        .tab {
            flex: 1;
            padding: 7px 8px;
            border: none;
            background: transparent;
            color: var(--text-secondary);
            font-size: 11px;
            font-weight: 600;
            cursor: pointer;
            border-radius: 6px;
            transition: all 0.2s ease;
            font-family: inherit;
        }

        .tab:hover {
            color: var(--text-primary);
            background: rgba(124, 58, 237, 0.1);
        }

        .tab.active {
            background: linear-gradient(135deg, var(--gradient-1), var(--gradient-2));
            color: #fff;
        }

        /* Chart Section */
        .section {
            background: var(--bg-card);
            border: 1px solid var(--border);
            border-radius: 10px;
            padding: 14px;
        }

        .section-title {
            font-size: 12px;
            font-weight: 700;
            margin-bottom: 12px;
            display: flex;
            align-items: center;
            gap: 6px;
        }

        .section-title .icon {
            font-size: 14px;
        }

        /* Weekly Chart */
        .chart {
            display: flex;
            align-items: flex-end;
            gap: 6px;
            height: 100px;
            padding-top: 8px;
        }

        .chart-bar-wrapper {
            flex: 1;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: 4px;
        }

        .chart-bar {
            width: 100%;
            border-radius: 4px 4px 2px 2px;
            background: linear-gradient(180deg, var(--gradient-1), var(--gradient-2));
            transition: height 0.5s cubic-bezier(0.4, 0, 0.2, 1);
            min-height: 2px;
            cursor: pointer;
            position: relative;
        }

        .chart-bar:hover {
            opacity: 0.85;
            transform: scaleX(1.1);
        }

        .chart-bar.today-bar {
            background: linear-gradient(180deg, var(--gradient-3), var(--gradient-2));
        }

        .chart-label {
            font-size: 9px;
            color: var(--text-secondary);
            font-weight: 600;
        }

        .chart-time {
            font-size: 8px;
            color: var(--text-secondary);
        }

        /* File List */
        .file-list {
            display: flex;
            flex-direction: column;
            gap: 4px;
            max-height: 400px;
            overflow-y: auto;
        }

        .file-item {
            display: flex;
            align-items: center;
            gap: 10px;
            padding: 8px 10px;
            border-radius: 8px;
            cursor: pointer;
            transition: background 0.15s ease;
            border: 1px solid transparent;
        }

        .file-item:hover {
            background: rgba(124, 58, 237, 0.08);
            border-color: var(--border);
        }

        .file-rank {
            font-size: 10px;
            font-weight: 800;
            color: var(--text-secondary);
            min-width: 18px;
            text-align: center;
        }

        .file-rank.top-1 {
            color: #fbbf24;
        }
        .file-rank.top-2 {
            color: #94a3b8;
        }
        .file-rank.top-3 {
            color: #cd7f32;
        }

        .file-icon {
            font-size: 16px;
            min-width: 20px;
            text-align: center;
        }

        .file-info {
            flex: 1;
            min-width: 0;
        }

        .file-name {
            font-size: 12px;
            font-weight: 600;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .file-path {
            font-size: 10px;
            color: var(--text-secondary);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .file-time {
            font-size: 12px;
            font-weight: 700;
            white-space: nowrap;
            background: linear-gradient(135deg, var(--gradient-1), var(--gradient-2));
            -webkit-background-clip: text;
            -webkit-text-fill-color: transparent;
            background-clip: text;
        }

        .file-bar-bg {
            height: 3px;
            background: var(--border);
            border-radius: 2px;
            margin-top: 4px;
            overflow: hidden;
        }

        .file-bar-fill {
            height: 100%;
            border-radius: 2px;
            background: linear-gradient(90deg, var(--gradient-1), var(--gradient-2));
            transition: width 0.5s ease;
        }

        /* File Type Breakdown */
        .type-list {
            display: flex;
            flex-direction: column;
            gap: 6px;
        }

        .type-item {
            display: flex;
            align-items: center;
            gap: 8px;
        }

        .type-dot {
            width: 10px;
            height: 10px;
            border-radius: 50%;
        }

        .type-name {
            font-size: 11px;
            font-weight: 600;
            flex: 1;
        }

        .type-time {
            font-size: 11px;
            color: var(--text-secondary);
            font-weight: 600;
        }

        .type-bar {
            width: 100%;
            height: 4px;
            background: var(--border);
            border-radius: 2px;
            overflow: hidden;
        }

        .type-bar-fill {
            height: 100%;
            border-radius: 2px;
            transition: width 0.5s ease;
        }

        /* Empty State */
        .empty-state {
            text-align: center;
            padding: 30px 16px;
            color: var(--text-secondary);
        }

        .empty-state .emoji {
            font-size: 32px;
            margin-bottom: 8px;
        }

        .empty-state p {
            font-size: 12px;
            line-height: 1.5;
        }

        /* Tab Panels */
        .tab-panel {
            display: none;
        }

        .tab-panel.active {
            display: block;
        }

        /* Scrollbar */
        ::-webkit-scrollbar {
            width: 4px;
        }

        ::-webkit-scrollbar-track {
            background: transparent;
        }

        ::-webkit-scrollbar-thumb {
            background: var(--border);
            border-radius: 4px;
        }

        ::-webkit-scrollbar-thumb:hover {
            background: var(--text-secondary);
        }

        /* Context Menu */
        .context-actions {
            display: none;
            position: absolute;
            right: 8px;
        }

        .file-item:hover .context-actions {
            display: flex;
        }

        .ctx-btn {
            background: none;
            border: none;
            color: var(--text-secondary);
            cursor: pointer;
            padding: 2px 4px;
            font-size: 12px;
            border-radius: 3px;
            font-family: inherit;
        }

        .ctx-btn:hover {
            background: rgba(255,255,255,0.1);
            color: var(--text-primary);
        }

        /* Animations */
        @keyframes fadeIn {
            from { opacity: 0; transform: translateY(8px); }
            to { opacity: 1; transform: translateY(0); }
        }

        .dashboard > * {
            animation: fadeIn 0.3s ease forwards;
        }

        .dashboard > *:nth-child(2) { animation-delay: 0.05s; }
        .dashboard > *:nth-child(3) { animation-delay: 0.1s; }
        .dashboard > *:nth-child(4) { animation-delay: 0.15s; }
        .dashboard > *:nth-child(5) { animation-delay: 0.2s; }
    </style>
</head>
<body>
    <div class="dashboard">
        <div class="header">
            <h1>⏱ File Time Tracker</h1>
            <div class="subtitle">Track your productivity</div>
        </div>

        <div class="stats-grid">
            <div class="stat-card today">
                <div class="stat-label">Today</div>
                <div class="stat-value" id="todayTime">0m</div>
            </div>
            <div class="stat-card total">
                <div class="stat-label">All Time</div>
                <div class="stat-value" id="totalTime">0m</div>
            </div>
            <div class="stat-card files">
                <div class="stat-label">Files</div>
                <div class="stat-value" id="fileCount">0</div>
            </div>
            <div class="stat-card streak">
                <div class="stat-label">Active Days</div>
                <div class="stat-value" id="activeDays">0</div>
            </div>
        </div>

        <div class="tabs">
            <button class="tab active" data-tab="today">Today</button>
            <button class="tab" data-tab="all">All Time</button>
            <button class="tab" data-tab="chart">Chart</button>
            <button class="tab" data-tab="types">Types</button>
        </div>

        <div id="tab-today" class="tab-panel active">
            <div class="section">
                <div class="section-title"><span class="icon">📅</span> Today's Activity</div>
                <div id="todayList" class="file-list"></div>
            </div>
        </div>

        <div id="tab-all" class="tab-panel">
            <div class="section">
                <div class="section-title"><span class="icon">📊</span> All Files</div>
                <div id="allList" class="file-list"></div>
            </div>
        </div>

        <div id="tab-chart" class="tab-panel">
            <div class="section">
                <div class="section-title"><span class="icon">📈</span> Last 7 Days</div>
                <div id="weeklyChart" class="chart"></div>
            </div>
        </div>

        <div id="tab-types" class="tab-panel">
            <div class="section">
                <div class="section-title"><span class="icon">🎨</span> File Types</div>
                <div id="typeList" class="type-list"></div>
            </div>
        </div>
    </div>

    <script>
        const vscode = acquireVsCodeApi();

        // File type icons
        const fileIcons = {
            '.ts': '🟦', '.tsx': '⚛️', '.js': '🟨', '.jsx': '⚛️',
            '.py': '🐍', '.java': '☕', '.go': '🔵', '.rs': '🦀',
            '.html': '🌐', '.css': '🎨', '.scss': '🎨', '.less': '🎨',
            '.json': '📋', '.xml': '📄', '.yaml': '📄', '.yml': '📄',
            '.md': '📝', '.txt': '📄', '.sh': '💻', '.bash': '💻',
            '.sql': '🗃️', '.graphql': '◼️', '.vue': '💚', '.svelte': '🔶',
            '.c': '🔧', '.cpp': '🔧', '.h': '🔧', '.cs': '💜',
            '.rb': '💎', '.php': '🐘', '.swift': '🍊', '.kt': '🟣',
            '.dart': '🎯', '.r': '📊', '.lua': '🌙',
            'no extension': '📄'
        };

        const typeColors = [
            '#7c3aed', '#2563eb', '#06b6d4', '#10b981', '#f59e0b',
            '#ef4444', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316'
        ];

        function formatTime(seconds) {
            if (seconds < 60) return seconds + 's';
            const h = Math.floor(seconds / 3600);
            const m = Math.floor((seconds % 3600) / 60);
            const s = seconds % 60;
            if (h > 0) return h + 'h ' + m + 'm';
            return m + 'm ' + s + 's';
        }

        function formatTimeShort(seconds) {
            if (seconds < 60) return seconds + 's';
            const h = Math.floor(seconds / 3600);
            const m = Math.floor((seconds % 3600) / 60);
            if (h > 0) return h + 'h' + m + 'm';
            return m + 'm';
        }

        function getFileIcon(fileName) {
            const ext = '.' + fileName.split('.').pop();
            return fileIcons[ext] || '📄';
        }

        function shortenPath(filePath) {
            const parts = filePath.split('/');
            if (parts.length <= 3) return filePath;
            return '.../' + parts.slice(-3).join('/');
        }

        // Tab switching
        document.querySelectorAll('.tab').forEach(tab => {
            tab.addEventListener('click', () => {
                document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
                document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
                tab.classList.add('active');
                document.getElementById('tab-' + tab.dataset.tab).classList.add('active');
            });
        });

        function renderFileList(entries, container, maxTime) {
            if (entries.length === 0) {
                container.innerHTML = '<div class="empty-state"><div class="emoji">📂</div><p>No files tracked yet.<br>Start editing to begin tracking!</p></div>';
                return;
            }

            const maxVal = maxTime || entries[0]?.totalSeconds || 1;
            container.innerHTML = entries.map((entry, i) => {
                const rankClass = i < 3 ? 'top-' + (i + 1) : '';
                const percentage = Math.max(2, (entry.totalSeconds / maxVal) * 100);
                return '<div class="file-item" onclick="openFile(\\''+entry.filePath.replace(/\\\\/g, '\\\\\\\\').replace(/'/g, "\\\\'")+'\\')" style="position:relative">' +
                    '<div class="file-rank ' + rankClass + '">' + (i + 1) + '</div>' +
                    '<div class="file-icon">' + getFileIcon(entry.fileName) + '</div>' +
                    '<div class="file-info">' +
                        '<div class="file-name">' + escapeHtml(entry.fileName) + '</div>' +
                        '<div class="file-path">' + escapeHtml(shortenPath(entry.filePath)) + '</div>' +
                        '<div class="file-bar-bg"><div class="file-bar-fill" style="width:' + percentage + '%"></div></div>' +
                    '</div>' +
                    '<div class="file-time">' + formatTime(entry.totalSeconds) + '</div>' +
                '</div>';
            }).join('');
        }

        function renderChart(weeklyData) {
            const container = document.getElementById('weeklyChart');
            const maxSeconds = Math.max(...weeklyData.map(d => d.seconds), 1);
            const today = new Date().toISOString().split('T')[0];
            const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

            container.innerHTML = weeklyData.map(d => {
                const height = Math.max(2, (d.seconds / maxSeconds) * 80);
                const date = new Date(d.date + 'T12:00:00');
                const dayName = dayNames[date.getDay()];
                const isToday = d.date === today;
                return '<div class="chart-bar-wrapper">' +
                    '<div class="chart-time">' + formatTimeShort(d.seconds) + '</div>' +
                    '<div class="chart-bar ' + (isToday ? 'today-bar' : '') + '" style="height:' + height + 'px" title="' + d.date + ': ' + formatTime(d.seconds) + '"></div>' +
                    '<div class="chart-label">' + dayName + '</div>' +
                '</div>';
            }).join('');
        }

        function renderTypes(types) {
            const container = document.getElementById('typeList');
            if (types.length === 0) {
                container.innerHTML = '<div class="empty-state"><div class="emoji">🎨</div><p>No file types tracked yet.</p></div>';
                return;
            }

            const maxSeconds = types[0]?.seconds || 1;
            container.innerHTML = types.map((t, i) => {
                const color = typeColors[i % typeColors.length];
                const percentage = Math.max(2, (t.seconds / maxSeconds) * 100);
                const icon = fileIcons[t.extension] || '📄';
                return '<div class="type-item">' +
                    '<div class="type-dot" style="background:' + color + '"></div>' +
                    '<span style="font-size:14px">' + icon + '</span>' +
                    '<div class="type-name">' + escapeHtml(t.extension) + '</div>' +
                    '<div class="type-time">' + formatTime(t.seconds) + '</div>' +
                '</div>' +
                '<div class="type-bar"><div class="type-bar-fill" style="width:' + percentage + '%;background:' + color + '"></div></div>';
            }).join('');
        }

        function openFile(filePath) {
            vscode.postMessage({ command: 'openFile', filePath: filePath });
        }

        function escapeHtml(str) {
            const div = document.createElement('div');
            div.textContent = str;
            return div.innerHTML;
        }

        // Count unique active days
        function countActiveDays(allEntries) {
            const days = new Set();
            allEntries.forEach(entry => {
                if (entry.sessions) {
                    entry.sessions.forEach(s => days.add(s.date));
                }
            });
            return days.size;
        }

        // Listen for data updates
        window.addEventListener('message', event => {
            const msg = event.data;
            if (msg.command === 'updateData') {
                const d = msg.data;

                document.getElementById('todayTime').textContent = formatTime(d.totalToday);
                document.getElementById('totalTime').textContent = formatTime(d.totalAllTime);
                document.getElementById('fileCount').textContent = d.fileCount;
                document.getElementById('activeDays').textContent = countActiveDays(d.allEntries);

                renderFileList(d.todayEntries, document.getElementById('todayList'), null);
                renderFileList(d.allEntries, document.getElementById('allList'), null);
                renderChart(d.weeklyData);
                renderTypes(d.fileTypes);
            }
        });

        // Request initial data
        vscode.postMessage({ command: 'refresh' });
    </script>
</body>
</html>`;
    }

    public dispose(): void {
        if (this.updateTimer) {
            clearInterval(this.updateTimer);
        }
    }
}
