/**
 * File Time Tracker - VS Code Extension
 * 
 * Tracks how much time you spend working on each file.
 * Features: status bar display, dashboard view, weekly charts,
 * file type breakdown, export data, and more.
 */
import * as vscode from 'vscode';
import { TimeTracker } from './tracker';
import { StatusBarManager } from './statusBar';
import { DashboardViewProvider } from './dashboard';
import * as fs from 'fs';
import * as path from 'path';

export function activate(context: vscode.ExtensionContext) {
    console.log('File Time Tracker is now active!');

    // Initialize core components
    const tracker = new TimeTracker(context);
    const statusBar = new StatusBarManager();
    const dashboardProvider = new DashboardViewProvider(context.extensionUri, tracker);

    // Register the webview view provider
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider(
            DashboardViewProvider.viewType,
            dashboardProvider
        )
    );

    // Start tracking
    tracker.start();

    // Listen for time updates to refresh status bar
    tracker.onDidUpdateTime((entry) => {
        statusBar.update(entry);
    });

    // --- Event Listeners ---

    // Track active editor changes
    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor((editor) => {
            if (editor) {
                tracker.setCurrentFile(editor.document.uri);
            } else {
                tracker.setCurrentFile(undefined);
            }
        })
    );

    // Track text changes (user is actively typing)
    context.subscriptions.push(
        vscode.workspace.onDidChangeTextDocument((event) => {
            if (vscode.window.activeTextEditor &&
                event.document === vscode.window.activeTextEditor.document) {
                tracker.recordActivity();
            }
        })
    );

    // Track selection changes (user is navigating)
    context.subscriptions.push(
        vscode.window.onDidChangeTextEditorSelection(() => {
            tracker.recordActivity();
        })
    );

    // Track scroll events (user is reading)
    context.subscriptions.push(
        vscode.window.onDidChangeTextEditorVisibleRanges(() => {
            tracker.recordActivity();
        })
    );

    // --- Commands ---

    // Show Dashboard
    context.subscriptions.push(
        vscode.commands.registerCommand('fileTimeTracker.showDashboard', () => {
            // Focus the dashboard sidebar view
            vscode.commands.executeCommand('workbench.view.extension.fileTimeTracker');
        })
    );

    // Show Current File Time
    context.subscriptions.push(
        vscode.commands.registerCommand('fileTimeTracker.showCurrentFileTime', () => {
            const entry = tracker.getCurrentFileEntry();
            if (entry) {
                const time = formatTimeDetailed(entry.totalSeconds);
                vscode.window.showInformationMessage(
                    `⏱ ${entry.fileName}: ${time}`
                );
            } else {
                vscode.window.showInformationMessage(
                    '⏱ No file is currently being tracked.'
                );
            }
        })
    );

    // Reset All Data
    context.subscriptions.push(
        vscode.commands.registerCommand('fileTimeTracker.resetAll', async () => {
            const answer = await vscode.window.showWarningMessage(
                'Are you sure you want to reset ALL tracking data? This cannot be undone.',
                { modal: true },
                'Yes, Reset All'
            );
            if (answer === 'Yes, Reset All') {
                tracker.resetAll();
                dashboardProvider.updateDashboard();
                vscode.window.showInformationMessage('✅ All tracking data has been reset.');
            }
        })
    );

    // Reset Current File
    context.subscriptions.push(
        vscode.commands.registerCommand('fileTimeTracker.resetCurrentFile', () => {
            const entry = tracker.getCurrentFileEntry();
            if (entry) {
                tracker.resetFile(entry.filePath);
                dashboardProvider.updateDashboard();
                vscode.window.showInformationMessage(
                    `✅ Reset tracking data for ${entry.fileName}`
                );
            } else {
                vscode.window.showInformationMessage(
                    'No file is currently active to reset.'
                );
            }
        })
    );

    // Export Data
    context.subscriptions.push(
        vscode.commands.registerCommand('fileTimeTracker.exportData', async () => {
            const data = tracker.exportData();
            const exportContent = JSON.stringify(data, null, 2);

            // Ask user where to save
            const uri = await vscode.window.showSaveDialog({
                defaultUri: vscode.Uri.file(
                    path.join(
                        vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || require('os').homedir(),
                        'file-time-tracker-export.json'
                    )
                ),
                filters: {
                    'JSON Files': ['json']
                }
            });

            if (uri) {
                fs.writeFileSync(uri.fsPath, exportContent, 'utf8');
                vscode.window.showInformationMessage(
                    `✅ Data exported to ${path.basename(uri.fsPath)}`
                );
            }
        })
    );

    // Cleanup on deactivation
    context.subscriptions.push({
        dispose: () => {
            tracker.stop();
            statusBar.dispose();
            dashboardProvider.dispose();
        }
    });
}

function formatTimeDetailed(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    const parts: string[] = [];
    if (hours > 0) { parts.push(`${hours} hour${hours !== 1 ? 's' : ''}`); }
    if (minutes > 0) { parts.push(`${minutes} minute${minutes !== 1 ? 's' : ''}`); }
    if (secs > 0 || parts.length === 0) { parts.push(`${secs} second${secs !== 1 ? 's' : ''}`); }

    return parts.join(', ');
}

export function deactivate() {
    console.log('File Time Tracker deactivated.');
}
