/**
 * StatusBarManager - Manages the status bar display
 */
import * as vscode from 'vscode';
import { FileTimeEntry } from './tracker';

export class StatusBarManager {
    private statusBarItem: vscode.StatusBarItem;

    constructor() {
        this.statusBarItem = vscode.window.createStatusBarItem(
            vscode.StatusBarAlignment.Right,
            100
        );
        this.statusBarItem.command = 'fileTimeTracker.showDashboard';
        this.statusBarItem.tooltip = 'Click to open File Time Tracker dashboard';
        this.updateIdle();
    }

    public update(entry: FileTimeEntry | null): void {
        const config = vscode.workspace.getConfiguration('fileTimeTracker');
        if (!config.get<boolean>('showStatusBar', true)) {
            this.statusBarItem.hide();
            return;
        }

        if (!entry) {
            this.updateIdle();
            return;
        }

        const time = this.formatTime(entry.totalSeconds);
        this.statusBarItem.text = `$(clock) ${time}`;
        this.statusBarItem.tooltip = `${entry.fileName}: ${time}\nClick to open dashboard`;
        this.statusBarItem.show();
    }

    private updateIdle(): void {
        this.statusBarItem.text = '$(clock) File Time Tracker';
        this.statusBarItem.tooltip = 'Click to open dashboard';
        this.statusBarItem.show();
    }

    private formatTime(seconds: number): string {
        if (seconds < 60) {
            return `${seconds}s`;
        }
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const secs = seconds % 60;

        if (hours > 0) {
            return `${hours}h ${minutes}m`;
        }
        return `${minutes}m ${secs}s`;
    }

    public dispose(): void {
        this.statusBarItem.dispose();
    }
}
