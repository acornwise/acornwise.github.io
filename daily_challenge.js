// ============================================================================
// AcornWise Daily Challenge — Enhanced UX, Azure AI Coach & AdSense Native
// ============================================================================

const IS_LOCALHOST =
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1';

// Live Azure Container Apps AI Coach Backend (Australia East)
const AI_BACKEND_URL =
    window.ACORNWISE_AI_BACKEND_URL ||
    (IS_LOCALHOST
        ? 'http://localhost:8080'
        : 'https://acornwise-ai-backend.delightfulfield-dfd66f3b.australiaeast.azurecontainerapps.io');

const DAILY_FREE_CREDITS = 2;
const HINT_COOLDOWN_SECONDS = 60;

const CATEGORIES = [
    'Abstraction',
    'Algorithms',
    'Decomposition',
    'Evaluation',
    'Modelling and Simulation',
    'Pattern Recognition'
];

const LS_SOLVED_CHALLENGES = 'acornwise_solvedChallenges';
const LS_DAILY_COMPLETION_RECORDS = 'acornwise_dailyCompletionRecords';
const LS_CURRENT_DAILY_SET = 'acornwise_currentDailySet';
const LS_LAST_DAILY_SELECTION_TIMESTAMP = 'acornwise_lastDailySelectionTimestamp';
const LS_ALL_METADATA_CACHE = 'acornwise_all_metadata_cache';
const LS_QUESTION_FILE_CACHE_PREFIX = 'acornwise_question_file_';
const LS_EDITOR_CONTENT_PREFIX = 'acornwise_editor_content_';
const LS_AI_CREDITS = 'acornwise_ai_credits_v3';

let editor;
let pyodide;
let currentChallengeData = null;
let typeListener;
let lastRunState = {
    ran: false,
    passed: false,
    failedTest: null,
    errorMessage: ''
};
let hintCooldownUntil = 0;
let hintCooldownTimer = null;

// ============================================================================
// Local Timezone Date Helpers (Fixes Melbourne AEST/AEDT UTC streak bug)
// ============================================================================
function getLocalDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function getSolvedChallengesData() {
    try {
        const data = localStorage.getItem(LS_SOLVED_CHALLENGES);
        return data ? JSON.parse(data) : {};
    } catch {
        return {};
    }
}

function getDailyCompletionRecords() {
    try {
        const records = localStorage.getItem(LS_DAILY_COMPLETION_RECORDS);
        return records ? JSON.parse(records) : {};
    } catch {
        return {};
    }
}

// ============================================================================
// Daily AI Credits Management (Backed by AdSense Offerwall + Display Units)
// ============================================================================
function getAiCreditsState() {
    const today = getLocalDateKey();
    try {
        const saved = JSON.parse(localStorage.getItem(LS_AI_CREDITS) || 'null');
        if (saved && saved.date === today && typeof saved.credits === 'number') {
            return saved;
        }
    } catch {
        // ignore parse error
    }
    const fresh = { date: today, credits: DAILY_FREE_CREDITS };
    localStorage.setItem(LS_AI_CREDITS, JSON.stringify(fresh));
    return fresh;
}

function setAiCredits(newAmount) {
    const state = { date: getLocalDateKey(), credits: Math.max(0, newAmount) };
    localStorage.setItem(LS_AI_CREDITS, JSON.stringify(state));
    updateCreditsUI();
}

function updateCreditsUI() {
    const credits = getAiCreditsState().credits;
    const el = document.getElementById('ai-credits-count');
    if (el) {
        el.textContent = String(credits);
    }
    const refillBtn = document.getElementById('refill-credits-btn');
    if (refillBtn) {
        refillBtn.classList.toggle('hidden', credits >= 2);
    }
}

function goToCreditRefill(targetProblemId, mode = 'refill') {
    const params = new URLSearchParams();
    if (targetProblemId) params.set('next', targetProblemId);
    params.set('mode', mode);
    window.location.href = `unlock_credits.html?${params.toString()}`;
}

// ============================================================================
// Progress Tracker & 90-Day Activity Heatmap
// ============================================================================
function renderActivityHeatmap() {
    const container = document.getElementById('activity-heatmap');
    if (!container) return;
    const records = getDailyCompletionRecords();
    const today = new Date();
    const cells = [];

    for (let i = 89; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        const key = getLocalDateKey(d);
        const count = records[key] || 0;
        let bg = 'bg-gray-100';
        if (count >= 5) bg = 'bg-indigo-600';
        else if (count >= 3) bg = 'bg-indigo-400';
        else if (count >= 1) bg = 'bg-indigo-200';
        cells.push(
            `<span class="heatmap-cell ${bg}" title="${key}: ${count} solved"></span>`
        );
    }
    container.innerHTML = cells.join('');
}

function updateHomepageProgressTracker() {
    const todayProgressEl = document.getElementById('today-progress');
    const currentDayEl = document.getElementById('current-day');
    const streakEl = document.getElementById('streak');
    const partiallySolvedEl = document.getElementById('partially-solved');
    const totalSolvedEl = document.getElementById('total-solved');
    const remainingDaysEl = document.getElementById('remaining-days');
    const progressFillEl = document.getElementById('progress-fill');

    if (!todayProgressEl || !streakEl || !totalSolvedEl || !progressFillEl) return;

    const solvedChallenges = getSolvedChallengesData();
    const dailySet = JSON.parse(localStorage.getItem(LS_CURRENT_DAILY_SET) || '[]');
    const dailyRecords = getDailyCompletionRecords();

    const solvedTodayCount = dailySet.filter(
        (id) => solvedChallenges[id] && solvedChallenges[id].passed
    ).length;
    const todayProgressPercentage =
        dailySet.length > 0 ? Math.round((solvedTodayCount / dailySet.length) * 100) : 0;
    const totalSolvedCount = Object.values(solvedChallenges).filter((v) => v && v.passed).length;

    let currentStreak = 0;
    const cursor = new Date();
    // If today isn't completed yet, still check yesterday so streak doesn't look broken mid-day
    const todayKey = getLocalDateKey(cursor);
    if (!dailyRecords[todayKey] || dailyRecords[todayKey] < 5) {
        cursor.setDate(cursor.getDate() - 1);
    }
    while (true) {
        const dateKey = getLocalDateKey(cursor);
        if (dailyRecords[dateKey] && dailyRecords[dateKey] >= 5) {
            currentStreak += 1;
            cursor.setDate(cursor.getDate() - 1);
        } else {
            break;
        }
    }

    const partiallySolvedDays = Object.values(dailyRecords).filter(
        (count) => count > 0 && count < 5
    ).length;

    const now = new Date();
    const startOfYear = new Date(now.getFullYear(), 0, 0);
    const dayOfYear = Math.floor((now - startOfYear) / (1000 * 60 * 60 * 24));
    const daysRemaining = Math.max(0, 365 - dayOfYear);

    todayProgressEl.textContent = `${todayProgressPercentage}%`;
    currentDayEl.textContent = String(dayOfYear);
    streakEl.textContent = String(currentStreak);
    partiallySolvedEl.textContent = String(partiallySolvedDays);
    totalSolvedEl.textContent = String(totalSolvedCount);
    remainingDaysEl.textContent = String(daysRemaining);
    progressFillEl.style.width = `${todayProgressPercentage}%`;

    renderActivityHeatmap();
}

// ============================================================================
// Safe Markdown & Diff Formatting Helpers
// ============================================================================
function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function renderSimpleMarkdown(md) {
    let html = escapeHtml(md);
    // Fenced code blocks
    html = html.replace(/```(?:python)?\n([\s\S]*?)```/g, '<pre><code>$1</code></pre>');
    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    // Bold
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    // Line breaks
    html = html.replace(/\n/g, '<br>');
    return html;
}

function renderDiffHtml(expected, actual) {
    const expLines = expected.split('\n');
    const actLines = actual.split('\n');
    const maxLen = Math.max(expLines.length, actLines.length);
    const rows = [];

    for (let i = 0; i < maxLen; i++) {
        const e = expLines[i] !== undefined ? expLines[i] : '';
        const a = actLines[i] !== undefined ? actLines[i] : '';
        if (e === a) {
            rows.push(`<div class="text-gray-600">  ${escapeHtml(a)}</div>`);
        } else {
            if (expLines[i] !== undefined) {
                rows.push(`<div><span class="diff-add">+ Expected: ${escapeHtml(e)}</span></div>`);
            }
            if (actLines[i] !== undefined) {
                rows.push(`<div><span class="diff-del">- Actual:   ${escapeHtml(a)}</span></div>`);
            }
        }
    }
    return rows.join('');
}

// ============================================================================
// Main App Initialisation
// ============================================================================
document.addEventListener('DOMContentLoaded', () => {
    const statusMessage = document.getElementById('status-message');
    statusMessage.textContent = 'Loading editor...';
    updateCreditsUI();

    // Register Service Worker to cache Pyodide & Monaco assets locally across problem loads
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    // Silently pre-warm Azure Container App while student reads the challenge
    fetch(`${AI_BACKEND_URL}/health`, { mode: 'cors' }).catch(() => {});

    const monacoReadyPromise = new Promise((resolve) => {
        require.config({
            paths: { vs: 'https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.48.0/min/vs' }
        });
        require(['vs/editor/editor.main'], () => resolve());
    });

    // Boot Pyodide in the background without blocking UI or editor
    const pyodideReadyPromise = (async () => {
        try {
            pyodide = await loadPyodide();
            return pyodide;
        } catch (error) {
            statusMessage.textContent = 'Failed to load Python environment.';
            throw error;
        }
    })();

    // Initialize challenge UI immediately without waiting for Monaco or Pyodide
    initializeApp(monacoReadyPromise, pyodideReadyPromise).catch((error) => {
        console.error('Initialization error:', error);
        statusMessage.textContent = `Initialization error: ${error.message}`;
    });

    async function initializeApp(monacoPromise, pyodidePromise) {
        const challengeListDiv = document.getElementById('challenge-list');
        const challengeTitle = document.getElementById('challenge-title');
        const categoryBadge = document.getElementById('challenge-category-badge');
        const markdownContentDiv = document.getElementById('markdown-content');
        const testCasesArea = document.getElementById('test-cases-area');
        const testCaseResultDiv = document.getElementById('test-case-result');
        const outputArea = document.getElementById('output-area');
        const runCodeBtn = document.getElementById('run-code-btn');
        const nextChallengeBtn = document.getElementById('next-challenge-btn');
        const retryChallengeBtn = document.getElementById('retry-challenge-btn');
        const skipChallengeBtn = document.getElementById('skip-challenge-btn');
        const resetCodeBtn = document.getElementById('reset-code-btn');
        const autosaveStatus = document.getElementById('autosave-status');
        const editorContainer = document.getElementById('editor-container');
        const challengeDateEl = document.getElementById('challenge-date');

        // Tabs & Custom Input
        const tabTestsBtn = document.getElementById('tab-tests-btn');
        const tabCustomBtn = document.getElementById('tab-custom-btn');
        const tabTestsPanel = document.getElementById('tab-tests-panel');
        const tabCustomPanel = document.getElementById('tab-custom-panel');
        const customStdinInput = document.getElementById('custom-stdin-input');
        const runCustomBtn = document.getElementById('run-custom-btn');

        // AI Coach elements
        const hint1Btn = document.getElementById('hint-1-btn');
        const hint2Btn = document.getElementById('hint-2-btn');
        const hint3Btn = document.getElementById('hint-3-btn');
        const aiSolutionBtn = document.getElementById('ai-solution-btn');
        const aiReviewBtn = document.getElementById('ai-review-btn');
        const explainErrorBtn = document.getElementById('explain-error-btn');
        const aiResponseBox = document.getElementById('ai-response-box');
        const aiResponseTitle = document.getElementById('ai-response-title');
        const aiResponseMeta = document.getElementById('ai-response-meta');
        const aiResponseContent = document.getElementById('ai-response-content');
        const aiCooldownLabel = document.getElementById('ai-cooldown-label');

        // Backup/Restore
        const exportBtn = document.getElementById('export-progress-btn');
        const importInput = document.getElementById('import-progress-input');

        // Tab Switching
        function switchTab(tab) {
            if (tab === 'tests') {
                tabTestsPanel.classList.remove('hidden');
                tabCustomPanel.classList.add('hidden');
                tabTestsBtn.className = 'px-4 py-2 text-sm font-bold text-indigo-600 border-b-2 border-indigo-600';
                tabCustomBtn.className = 'px-4 py-2 text-sm font-semibold text-gray-500 hover:text-gray-800 border-b-2 border-transparent';
            } else {
                tabTestsPanel.classList.add('hidden');
                tabCustomPanel.classList.remove('hidden');
                tabCustomBtn.className = 'px-4 py-2 text-sm font-bold text-indigo-600 border-b-2 border-indigo-600';
                tabTestsBtn.className = 'px-4 py-2 text-sm font-semibold text-gray-500 hover:text-gray-800 border-b-2 border-transparent';
            }
        }
        tabTestsBtn.addEventListener('click', () => switchTab('tests'));
        tabCustomBtn.addEventListener('click', () => switchTab('custom'));

        // Export / Import Progress
        if (exportBtn) {
            exportBtn.addEventListener('click', () => {
                const backup = {
                    version: 1,
                    exportedAt: new Date().toISOString(),
                    solvedChallenges: getSolvedChallengesData(),
                    dailyCompletionRecords: getDailyCompletionRecords()
                };
                const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `acornwise-progress-${getLocalDateKey()}.json`;
                a.click();
                URL.revokeObjectURL(url);
            });
        }
        if (importInput) {
            importInput.addEventListener('change', (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => {
                    try {
                        const parsed = JSON.parse(reader.result);
                        if (parsed.solvedChallenges) {
                            localStorage.setItem(LS_SOLVED_CHALLENGES, JSON.stringify(parsed.solvedChallenges));
                        }
                        if (parsed.dailyCompletionRecords) {
                            localStorage.setItem(LS_DAILY_COMPLETION_RECORDS, JSON.stringify(parsed.dailyCompletionRecords));
                        }
                        updateHomepageProgressTracker();
                        alert('Progress restored! Refreshing page...');
                        window.location.reload();
                    } catch {
                        alert('Invalid backup JSON file.');
                    }
                };
                reader.readAsText(file);
            });
        }

        // AI Coach Button State Helpers
        function updateAiButtonStates() {
            const now = Date.now();
            const inCooldown = now < hintCooldownUntil;

            // Effort Gate for Hint 3 & Show Solution
            const canDebug = lastRunState.ran && !lastRunState.passed;
            hint3Btn.disabled = !canDebug || inCooldown;
            if (canDebug && !inCooldown) {
                hint3Btn.className =
                    'text-xs font-semibold px-3.5 py-2 rounded-xl bg-white text-gray-800 border border-rose-200 hover:border-rose-400 hover:text-rose-700 transition flex items-center gap-1.5';
                hint3Btn.innerHTML =
                    '<i class="fa-solid fa-bug text-rose-500"></i><span>Hint 3: Debug My Code</span><span class="text-[10px] text-gray-400">(1⚡)</span>';
            } else {
                hint3Btn.className =
                    'text-xs font-semibold px-3.5 py-2 rounded-xl bg-white text-gray-400 border border-gray-200 cursor-not-allowed transition flex items-center gap-1.5';
                hint3Btn.innerHTML =
                    '<i class="fa-solid fa-bug text-rose-300"></i><span>Hint 3: Debug My Code</span><span class="text-[10px]">(Run first • 1⚡)</span>';
            }

            if (aiSolutionBtn) {
                aiSolutionBtn.disabled = !canDebug;
                if (canDebug) {
                    aiSolutionBtn.className =
                        'text-xs font-semibold px-3.5 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-300 hover:bg-amber-100 hover:border-amber-400 transition flex items-center gap-1.5';
                    aiSolutionBtn.innerHTML =
                        '<i class="fa-solid fa-key text-amber-600"></i><span>Show Solution</span><span class="text-[10px] text-amber-700">(2⚡)</span>';
                } else {
                    aiSolutionBtn.className =
                        'text-xs font-semibold px-3.5 py-2 rounded-xl bg-white text-gray-400 border border-gray-200 cursor-not-allowed transition flex items-center gap-1.5';
                    aiSolutionBtn.innerHTML =
                        '<i class="fa-solid fa-key text-amber-300"></i><span>Show Solution</span><span class="text-[10px]">(Run first • 2⚡)</span>';
                }
            }

            // Hint 1 & 2 cooldown state
            [hint1Btn, hint2Btn].forEach((btn) => {
                btn.disabled = inCooldown;
                btn.classList.toggle('opacity-50', inCooldown);
                btn.classList.toggle('cursor-not-allowed', inCooldown);
            });

            // Code Review unlocked when passed
            const solved = getSolvedChallengesData();
            const isPassed =
                lastRunState.passed ||
                (currentChallengeData && solved[currentChallengeData.id]?.passed);

            aiReviewBtn.disabled = !isPassed;
            if (isPassed) {
                aiReviewBtn.className =
                    'text-xs font-bold px-3.5 py-2 rounded-xl bg-indigo-600 text-white border border-indigo-600 hover:bg-indigo-700 transition shadow-sm flex items-center gap-1.5 ml-auto';
                aiReviewBtn.innerHTML =
                    '<i class="fa-solid fa-code-compare"></i><span>AI Code Review</span><span class="text-[10px] text-indigo-100">(2⚡)</span>';
            } else {
                aiReviewBtn.className =
                    'text-xs font-bold px-3.5 py-2 rounded-xl bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed transition flex items-center gap-1.5 ml-auto';
                aiReviewBtn.innerHTML =
                    '<i class="fa-solid fa-code-compare"></i><span>AI Code Review</span><span class="text-[10px]">(Pass first • 2⚡)</span>';
            }

            // Explain Error button
            if (lastRunState.errorMessage) {
                explainErrorBtn.classList.remove('hidden');
            } else {
                explainErrorBtn.classList.add('hidden');
            }
        }

        function startHintCooldown() {
            hintCooldownUntil = Date.now() + HINT_COOLDOWN_SECONDS * 1000;
            if (hintCooldownTimer) clearInterval(hintCooldownTimer);

            const tick = () => {
                const remaining = Math.ceil((hintCooldownUntil - Date.now()) / 1000);
                if (remaining <= 0) {
                    clearInterval(hintCooldownTimer);
                    hintCooldownTimer = null;
                    aiCooldownLabel.classList.add('hidden');
                    updateAiButtonStates();
                } else {
                    aiCooldownLabel.textContent = `Next hint in ${remaining}s`;
                    aiCooldownLabel.classList.remove('hidden');
                    updateAiButtonStates();
                }
            };
            tick();
            hintCooldownTimer = setInterval(tick, 1000);
        }

        function ensureCredits(cost, title) {
            const state = getAiCreditsState();
            if (state.credits >= cost) return true;
            const targetId = currentChallengeData ? currentChallengeData.id : '';
            const refillUrl = `unlock_credits.html?next=${encodeURIComponent(targetId)}&mode=refill`;
            aiResponseBox.classList.remove('hidden');
            aiResponseTitle.textContent = title;
            aiResponseMeta.textContent = `Need ${cost}⚡`;
            aiResponseContent.innerHTML = `
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p class="text-gray-700 text-sm">
                        You have <strong>${state.credits}⚡</strong> AI Credits (this action needs <strong>${cost}⚡</strong>). Watch a short ad to earn <strong>+2 AI Credits</strong>—your code is auto-saved!
                    </p>
                    <a href="${refillUrl}" class="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition shadow-sm">
                        <i class="fa-solid fa-play-circle"></i>
                        <span>Watch Ad (+2⚡)</span>
                    </a>
                </div>
            `;
            return false;
        }

        function showAiLoading(title) {
            aiResponseBox.classList.remove('hidden');
            aiResponseTitle.textContent = title;
            aiResponseMeta.textContent = 'Thinking...';
            aiResponseContent.innerHTML =
                '<div class="flex items-center gap-2 text-indigo-600"><i class="fa-solid fa-spinner fa-spin"></i><span>Asking AcornWise AI Coach...</span></div>';
        }

        function showAiResult(title, markdownText, metaText) {
            aiResponseBox.classList.remove('hidden');
            aiResponseTitle.textContent = title;
            aiResponseMeta.textContent = metaText;
            aiResponseContent.innerHTML = renderSimpleMarkdown(markdownText);
        }

        function showAiError(title, message) {
            aiResponseBox.classList.remove('hidden');
            aiResponseTitle.textContent = title;
            aiResponseMeta.textContent = 'Notice';
            aiResponseContent.innerHTML = `<p class="text-rose-600 font-medium">${escapeHtml(message)}</p>`;
        }

        async function callAiCoachStream({ endpoint, body, title, cost, responseField, startCooldown = false }) {
            if (!ensureCredits(cost, title)) return;

            showAiLoading(title);
            try {
                const resp = await fetch(`${AI_BACKEND_URL}${endpoint}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ ...body, stream: true })
                });

                const contentType = resp.headers.get('content-type') || '';
                if (!resp.ok) {
                    const errData = await resp.json().catch(() => ({}));
                    showAiError(title, errData.error || 'Could not retrieve AI response.');
                    return;
                }

                // Cached or non-streamed JSON response
                if (!contentType.includes('text/event-stream') || !resp.body) {
                    const data = await resp.json();
                    if (!data.cached) {
                        setAiCredits(getAiCreditsState().credits - cost);
                        if (startCooldown) startHintCooldown();
                    }
                    const meta = data.cached
                        ? 'Cached • 0⚡'
                        : `${data.model || 'gpt-6.1-terra'} • -${cost}⚡`;
                    showAiResult(title, data[responseField] || '', meta);
                    return;
                }

                // Live SSE streaming response
                aiResponseBox.classList.remove('hidden');
                aiResponseTitle.textContent = title;
                aiResponseMeta.textContent = 'Streaming...';
                aiResponseContent.innerHTML = '';

                const reader = resp.body.getReader();
                const decoder = new TextDecoder('utf-8');
                let sseBuffer = '';
                let accumulated = '';
                let finalModel = 'gpt-6.1-terra';

                while (true) {
                    const { value, done } = await reader.read();
                    if (done) break;
                    sseBuffer += decoder.decode(value, { stream: true });
                    const events = sseBuffer.split('\n\n');
                    sseBuffer = events.pop() || '';

                    for (const evt of events) {
                        const line = evt.trim();
                        if (!line.startsWith('data:')) continue;
                        const jsonStr = line.slice(5).trim();
                        if (!jsonStr) continue;
                        try {
                            const payload = JSON.parse(jsonStr);
                            if (payload.delta) {
                                accumulated += payload.delta;
                                aiResponseContent.innerHTML = renderSimpleMarkdown(accumulated);
                            }
                            if (payload.done && payload.model) {
                                finalModel = payload.model;
                            }
                        } catch {
                            // ignore malformed chunk
                        }
                    }
                }

                if (accumulated.trim()) {
                    setAiCredits(getAiCreditsState().credits - cost);
                    if (startCooldown) startHintCooldown();
                    aiResponseMeta.textContent = `${finalModel} • -${cost}⚡`;
                } else {
                    showAiError(title, 'Empty response received from AI Coach.');
                }
            } catch {
                showAiError(
                    title,
                    'AI Coach server is unreachable right now. Please try again shortly.'
                );
            }
        }

        async function requestAiHint(level) {
            if (!currentChallengeData) return;
            const labels = {
                1: 'Hint 1: Approach',
                2: 'Hint 2: Step-by-Step Structure',
                3: 'Hint 3: Debugging Your Code'
            };
            await callAiCoachStream({
                endpoint: '/api/coach/hint',
                body: {
                    problemId: currentChallengeData.id,
                    title: currentChallengeData.title,
                    description: currentChallengeData.description_md || '',
                    level,
                    code: level === 3 ? (editor ? editor.getValue() : pendingEditorValue) : '',
                    failedTest: level === 3 ? lastRunState.failedTest : null,
                    errorMessage: level === 3 ? lastRunState.errorMessage : ''
                },
                title: labels[level],
                cost: 1,
                responseField: 'hint',
                startCooldown: true
            });
        }

        async function requestAiExplainError() {
            if (!currentChallengeData || !lastRunState.errorMessage) return;
            await callAiCoachStream({
                endpoint: '/api/coach/explain-error',
                body: {
                    problemId: currentChallengeData.id,
                    title: currentChallengeData.title,
                    code: editor ? editor.getValue() : pendingEditorValue,
                    errorMessage: lastRunState.errorMessage
                },
                title: 'Error Explanation',
                cost: 1,
                responseField: 'explanation'
            });
        }

        async function requestAiSolution() {
            if (!currentChallengeData) return;
            await callAiCoachStream({
                endpoint: '/api/coach/solution',
                body: {
                    problemId: currentChallengeData.id,
                    title: currentChallengeData.title,
                    description: currentChallengeData.description_md || '',
                    code: editor ? editor.getValue() : pendingEditorValue,
                    failedTest: lastRunState.failedTest,
                    errorMessage: lastRunState.errorMessage
                },
                title: 'Solution & Explanation (Based on Your Code)',
                cost: 2,
                responseField: 'solution'
            });
        }

        async function requestAiReview() {
            if (!currentChallengeData) return;
            await callAiCoachStream({
                endpoint: '/api/coach/review',
                body: {
                    problemId: currentChallengeData.id,
                    title: currentChallengeData.title,
                    description: currentChallengeData.description_md || '',
                    code: editor.getValue()
                },
                title: 'AI Code Review (GPT-6.1 Terra)',
                cost: 2,
                responseField: 'review'
            });
        }

        hint1Btn.addEventListener('click', () => requestAiHint(1));
        hint2Btn.addEventListener('click', () => requestAiHint(2));
        hint3Btn.addEventListener('click', () => requestAiHint(3));
        if (aiSolutionBtn) aiSolutionBtn.addEventListener('click', requestAiSolution);
        explainErrorBtn.addEventListener('click', requestAiExplainError);
        aiReviewBtn.addEventListener('click', requestAiReview);

        // ====================================================================
        // Challenge Navigation & Editor Setup
        // ====================================================================
        const refillCreditsBtn = document.getElementById('refill-credits-btn');
        if (refillCreditsBtn) {
            refillCreditsBtn.addEventListener('click', () => {
                goToCreditRefill(currentChallengeData ? currentChallengeData.id : '', 'refill');
            });
        }

        function navigateToProblem(nextId) {
            if (!nextId) return;
            if (currentChallengeData && currentChallengeData.id === nextId) return;

            // Ensure every new problem starts with at least 2 AI Credits:
            // Only show the Offerwall ad page if credits < 2; otherwise switch instantly!
            if (getAiCreditsState().credits < 2) {
                goToCreditRefill(nextId, 'new_problem');
                return;
            }

            const url = new URL(window.location.href);
            url.searchParams.set('q', nextId);
            window.history.replaceState({}, '', url.toString());
            loadChallenge(nextId);
        }

        const handleSkipChallenge = (challengeId) => {
            if (!challengeId) return;
            const dailySet = JSON.parse(localStorage.getItem(LS_CURRENT_DAILY_SET) || '[]');
            const solvedChallenges = getSolvedChallengesData();
            const currentIndex = dailySet.findIndex((id) => id === challengeId);

            if (currentIndex !== -1) {
                for (let i = currentIndex + 1; i < dailySet.length; i++) {
                    const nextId = dailySet[i];
                    if (!solvedChallenges[nextId] || !solvedChallenges[nextId].passed) {
                        navigateToProblem(nextId);
                        return;
                    }
                }
                for (let i = 0; i < currentIndex; i++) {
                    const nextId = dailySet[i];
                    if (!solvedChallenges[nextId] || !solvedChallenges[nextId].passed) {
                        navigateToProblem(nextId);
                        return;
                    }
                }
            }

            const allTodaySolved = dailySet.every(
                (id) => solvedChallenges[id] && solvedChallenges[id].passed
            );
            statusMessage.textContent = allTodaySolved
                ? "🎉 Congratulations! You've completed all 5 of today's challenges!"
                : "You've reached the end of today's list.";
        };

        statusMessage.textContent = 'Loading challenge...';
        let pendingEditorValue = '# Loading starter code...';
        let pendingEditorKey = '';

        // Mount Monaco Editor asynchronously as soon as it is ready
        const monacoMountedPromise = monacoPromise.then(() => {
            editor = monaco.editor.create(editorContainer, {
                value: pendingEditorValue,
                language: 'python',
                theme: 'vs-light',
                automaticLayout: true,
                minimap: { enabled: false },
                fontSize: 14
            });

            // Ctrl/Cmd + Enter shortcut to run code
            editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
                runCode();
            });

            if (pendingEditorKey) {
                typeListener = editor.onDidChangeModelContent(() => {
                    localStorage.setItem(pendingEditorKey, editor.getValue());
                    if (autosaveStatus) autosaveStatus.textContent = 'Saved just now';
                });
            }
            return editor;
        });

        async function fetchAllMetadata() {
            const cachedMetadata = localStorage.getItem(LS_ALL_METADATA_CACHE);
            if (cachedMetadata) {
                try {
                    const parsed = JSON.parse(cachedMetadata);
                    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
                } catch {
                    localStorage.removeItem(LS_ALL_METADATA_CACHE);
                }
            }

            const results = await Promise.all(
                CATEGORIES.map(async (category) => {
                    try {
                        const response = await fetch(`questions/${category}.json`);
                        const questions = await response.json();
                        return Array.isArray(questions)
                            ? questions.map((q) => ({
                                  id: q.id,
                                  title: q.title,
                                  category: q.category
                              }))
                            : [];
                    } catch (error) {
                        console.error(`Failed to fetch metadata for category: ${category}`, error);
                        return [];
                    }
                })
            );

            const allMetadata = results.flat();
            localStorage.setItem(LS_ALL_METADATA_CACHE, JSON.stringify(allMetadata));
            return allMetadata;
        }

        const allMetadata = await fetchAllMetadata();

        function selectDailyChallenges(metadata) {
            if (!Array.isArray(metadata) || metadata.length === 0) return [];
            const solvedChallenges = getSolvedChallengesData();
            const unsolved = metadata.filter(
                (m) => m && m.id && (!solvedChallenges[m.id] || !solvedChallenges[m.id].passed)
            );
            const solved = metadata.filter(
                (m) => m && m.id && solvedChallenges[m.id] && solvedChallenges[m.id].passed
            );

            let selected = [...unsolved];
            if (selected.length < 5) {
                const availableSolved = [...solved].sort(() => 0.5 - Math.random());
                while (selected.length < 5 && availableSolved.length > 0) {
                    const choice = availableSolved.pop();
                    if (choice && !selected.find((s) => s.id === choice.id)) {
                        selected.push(choice);
                    }
                }
            }
            if (selected.length > 5) {
                selected.sort(() => 0.5 - Math.random());
                selected = selected.slice(0, 5);
            }
            return selected.map((s) => s.id);
        }

        const today = getLocalDateKey();
        challengeDateEl.textContent = new Date().toLocaleDateString('en-AU', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });

        const lastSelectionTimestamp = localStorage.getItem(LS_LAST_DAILY_SELECTION_TIMESTAMP);
        if (lastSelectionTimestamp !== today) {
            const dailySet = selectDailyChallenges(allMetadata);
            localStorage.setItem(LS_CURRENT_DAILY_SET, JSON.stringify(dailySet));
            localStorage.setItem(LS_LAST_DAILY_SELECTION_TIMESTAMP, today);
        }

        const dailySetIds = JSON.parse(localStorage.getItem(LS_CURRENT_DAILY_SET) || '[]');
        const solvedChallenges = getSolvedChallengesData();

        challengeListDiv.innerHTML = dailySetIds
            .map((id, idx) => {
                const metadata = allMetadata.find((m) => m.id === id);
                if (!metadata) return '';
                const isPassed = solvedChallenges[id] && solvedChallenges[id].passed;
                return `
                    <a href="?q=${encodeURIComponent(id)}" class="challenge-link block p-3 rounded-xl border border-gray-100 hover:bg-indigo-50/50 transition ${isPassed ? 'passed bg-gray-50' : 'bg-white'}" data-challenge-id="${id}">
                        <div class="flex items-center justify-between gap-2">
                            <span class="text-sm font-semibold text-gray-800 truncate">${idx + 1}. ${escapeHtml(metadata.title)}</span>
                            ${isPassed ? '<span class="tick-mark text-sm">✅</span>' : ''}
                        </div>
                        <span class="inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded bg-gray-100 text-gray-600">${escapeHtml(metadata.category)}</span>
                    </a>
                `;
            })
            .join('');

        // Switch problems cleanly: instant if credits >= 2, Offerwall refill if credits < 2
        document.querySelectorAll('.challenge-link').forEach((link) => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const id = e.currentTarget.dataset.challengeId;
                navigateToProblem(id);
            });
        });

        // Load challenge from URL param (?q=...) or first unsolved
        const urlQ = new URLSearchParams(window.location.search).get('q');
        const initialId =
            (urlQ && dailySetIds.includes(urlQ) && urlQ) ||
            dailySetIds.find((id) => !solvedChallenges[id] || !solvedChallenges[id].passed) ||
            dailySetIds[0];

        if (initialId) {
            loadChallenge(initialId);
        }

        if (pyodide) {
            statusMessage.textContent = 'Ready to code!';
        } else {
            statusMessage.textContent = 'Editor ready • Loading Python runtime...';
            pyodideReadyPromise
                .then(() => {
                    if (statusMessage.textContent.startsWith('Editor ready')) {
                        statusMessage.textContent = 'Ready to code!';
                    }
                })
                .catch(() => {});
        }

        async function loadChallenge(id) {
            document.querySelectorAll('.challenge-link').forEach((link) => {
                link.classList.remove('ring-2', 'ring-indigo-500', 'bg-indigo-50/70');
            });
            const currentLink = document.querySelector(`.challenge-link[data-challenge-id="${id}"]`);
            if (currentLink) {
                currentLink.classList.add('ring-2', 'ring-indigo-500', 'bg-indigo-50/70');
            }

            const metadata = allMetadata.find((m) => m.id === id);
            if (!metadata) {
                challengeTitle.textContent = 'Error: Challenge not found.';
                return;
            }
            challengeTitle.textContent = metadata.title;
            categoryBadge.textContent = metadata.category;
            categoryBadge.classList.remove('hidden');

            // Reset per-challenge UI state
            lastRunState = { ran: false, passed: false, failedTest: null, errorMessage: '' };
            aiResponseBox.classList.add('hidden');
            nextChallengeBtn.classList.add('hidden');
            testCaseResultDiv.classList.add('hidden');
            markdownContentDiv.innerHTML = '<p>Loading description...</p>';
            testCasesArea.innerHTML = '';
            outputArea.innerHTML = '<pre>Output will be shown here...</pre>';
            pendingEditorValue = '# Loading starter code...';
            if (editor) editor.setValue(pendingEditorValue);

            const cacheKey = `${LS_QUESTION_FILE_CACHE_PREFIX}${id}`;
            let challenge;
            const cachedChallenge = localStorage.getItem(cacheKey);
            if (cachedChallenge) {
                challenge = JSON.parse(cachedChallenge);
            } else {
                const response = await fetch(`questions/${metadata.category}.json`);
                const questions = await response.json();
                challenge = questions.find((q) => q.id === id);
                localStorage.setItem(cacheKey, JSON.stringify(challenge));
            }

            currentChallengeData = challenge;

            const descriptionHTML = (challenge.description_md || '')
                .replace(/\\n/g, '\n')
                .replace(/\\t/g, '\t')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                .replace(/\n/g, '<br>');
            markdownContentDiv.innerHTML = descriptionHTML;

            const editorContentKey = `${LS_EDITOR_CONTENT_PREFIX}${id}`;
            const solved = getSolvedChallengesData();
            const isSolved = solved[id] && solved[id].passed;

            const savedEditorContent = localStorage.getItem(editorContentKey);
            const initialCode = savedEditorContent || challenge.starter_code || '';
            pendingEditorValue = initialCode;
            pendingEditorKey = editorContentKey;

            if (editor) {
                editor.setValue(initialCode);
                if (typeListener) typeListener.dispose();
                typeListener = editor.onDidChangeModelContent(() => {
                    localStorage.setItem(editorContentKey, editor.getValue());
                    if (autosaveStatus) autosaveStatus.textContent = 'Saved just now';
                });
            }

            skipChallengeBtn.style.display = isSolved ? 'none' : '';
            if (isSolved) {
                nextChallengeBtn.classList.remove('hidden');
            }

            const testCasesHTML = (currentChallengeData.test_cases || [])
                .map((tc, index) => {
                    const formattedInput = tc.input
                        .join(', ')
                        .replace(/\\n/g, '\n')
                        .replace(/\\t/g, '\t');
                    const expectedStr = String(tc.expected_output)
                        .replace(/\\n/g, '\n')
                        .replace(/\\t/g, '\t');
                    return `
                        <div id="test-case-container-${index}" class="p-3 border border-gray-200 rounded-xl bg-gray-50">
                            <div class="flex items-center justify-between mb-1">
                                <strong class="text-xs uppercase tracking-wider text-gray-700">Test ${index + 1}</strong>
                                <span id="test-case-status-${index}" class="text-xs font-semibold text-gray-400">Not run</span>
                            </div>
                            <pre class="text-xs text-gray-700 whitespace-pre-wrap" id="test-case-details-${index}">Input: ${escapeHtml(formattedInput)}\nExpected: ${escapeHtml(expectedStr)}</pre>
                            <div id="test-case-diff-${index}" class="hidden mt-2 p-2 rounded-lg bg-white border border-red-100 font-mono text-xs overflow-x-auto"></div>
                        </div>
                    `;
                })
                .join('');
            testCasesArea.innerHTML = testCasesHTML;

            updateAiButtonStates();
        }

        async function executePythonWithInput(code, inputStr) {
            const pythonCode = `
import sys, io
_orig_stdin = sys.stdin
_orig_stdout = sys.stdout
sys.stdin = io.StringIO(${JSON.stringify(inputStr)})
_output_capture = io.StringIO()
sys.stdout = _output_capture
try:
    exec(${JSON.stringify(code)}, {"__name__": "__main__"})
finally:
    sys.stdin = _orig_stdin
    sys.stdout = _orig_stdout
_output_capture.getvalue()
            `;
            return await pyodide.runPythonAsync(pythonCode);
        }

        async function runCode() {
            if (!currentChallengeData) return;
            switchTab('tests');
            if (!pyodide) {
                outputArea.innerHTML = '<pre>Waiting for Python runtime to finish loading...</pre>';
                await pyodideReadyPromise;
            }
            const code = editor ? editor.getValue() : pendingEditorValue;
            outputArea.innerHTML = '<pre>Running tests...</pre>';
            lastRunState = { ran: true, passed: false, failedTest: null, errorMessage: '' };

            try {
                // Run test cases sequentially so sys.stdin/sys.stdout never collide
                const results = [];
                for (const tc of currentChallengeData.test_cases) {
                    const out = await executePythonWithInput(code, tc.input.join('\n'));
                    results.push(out);
                }

                if (results && results.length > 0) {
                    outputArea.innerHTML = `<pre>${escapeHtml(results[0] || '')}</pre>`;
                } else {
                    outputArea.innerHTML = '<pre>No output was produced.</pre>';
                }

                let allPassed = true;
                results.forEach((actualOutput, i) => {
                    const tc = currentChallengeData.test_cases[i];
                    const expected = tc.expected_output.toString().trim();
                    const actual = actualOutput.toString().trim();
                    const passed = actual === expected;

                    if (!passed) {
                        allPassed = false;
                        if (!lastRunState.failedTest) {
                            lastRunState.failedTest = { input: tc.input, expected, actual };
                        }
                    }

                    const container = document.getElementById(`test-case-container-${i}`);
                    const statusBadge = document.getElementById(`test-case-status-${i}`);
                    const details = document.getElementById(`test-case-details-${i}`);
                    const diffBox = document.getElementById(`test-case-diff-${i}`);

                    if (container && details) {
                        container.className = `p-3 border rounded-xl ${
                            passed
                                ? 'bg-green-50/70 border-green-200'
                                : 'bg-red-50/70 border-red-200'
                        }`;
                        if (statusBadge) {
                            statusBadge.textContent = passed ? 'Passed ✓' : 'Failed ✗';
                            statusBadge.className = `text-xs font-bold ${
                                passed ? 'text-green-700' : 'text-red-700'
                            }`;
                        }
                        details.textContent = `Input: ${tc.input.join(', ')}\nExpected: ${expected}\nActual: ${actual}`;
                        if (diffBox) {
                            if (!passed) {
                                diffBox.innerHTML = renderDiffHtml(expected, actual);
                                diffBox.classList.remove('hidden');
                            } else {
                                diffBox.classList.add('hidden');
                            }
                        }
                    }
                });

                testCaseResultDiv.classList.remove('hidden');
                testCaseResultDiv.textContent = allPassed
                    ? 'All tests passed! Great job — try AI Code Review or move to the next challenge.'
                    : 'Some tests failed. Check the highlighted diff above or ask AI Coach for a hint.';
                testCaseResultDiv.className = `mt-4 text-center text-sm font-semibold p-3 rounded-xl ${
                    allPassed ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                }`;

                lastRunState.passed = allPassed;

                if (allPassed) {
                    nextChallengeBtn.classList.remove('hidden');
                    const solved = getSolvedChallengesData();
                    const isAlreadySolved =
                        solved[currentChallengeData.id] && solved[currentChallengeData.id].passed;

                    if (!isAlreadySolved) {
                        solved[currentChallengeData.id] = {
                            passed: true,
                            timestamp: new Date().toISOString()
                        };
                        localStorage.setItem(LS_SOLVED_CHALLENGES, JSON.stringify(solved));
                        const records = getDailyCompletionRecords();
                        const todayStr = getLocalDateKey();
                        records[todayStr] = (records[todayStr] || 0) + 1;
                        localStorage.setItem(LS_DAILY_COMPLETION_RECORDS, JSON.stringify(records));
                        updateHomepageProgressTracker();

                        const link = document.querySelector(
                            `.challenge-link[data-challenge-id="${currentChallengeData.id}"]`
                        );
                        if (link && !link.querySelector('.tick-mark')) {
                            link.classList.add('passed');
                            const row = link.querySelector('div');
                            if (row) row.insertAdjacentHTML('beforeend', '<span class="tick-mark text-sm">✅</span>');
                        }
                    }
                }
            } catch (error) {
                lastRunState.errorMessage = String(error);
                outputArea.innerHTML = `<pre class="text-red-600">${escapeHtml(error)}</pre>`;
                testCaseResultDiv.classList.remove('hidden');
                testCaseResultDiv.textContent =
                    'Runtime or syntax error occurred. Click "Explain This Error" above Output for help!';
                testCaseResultDiv.className =
                    'mt-4 text-center text-sm font-semibold p-3 rounded-xl bg-red-100 text-red-800';
            } finally {
                updateAiButtonStates();
            }
        }

        async function runCustomInput() {
            if (!pyodide) {
                outputArea.innerHTML = '<pre>Waiting for Python runtime to finish loading...</pre>';
                await pyodideReadyPromise;
            }
            const code = editor ? editor.getValue() : pendingEditorValue;
            const stdinStr = customStdinInput.value || '';
            outputArea.innerHTML = '<pre>Running with custom input...</pre>';
            lastRunState.errorMessage = '';

            try {
                const out = await executePythonWithInput(code, stdinStr);
                outputArea.innerHTML = `<pre>${escapeHtml(out || '(no output)')}</pre>`;
            } catch (error) {
                lastRunState.errorMessage = String(error);
                outputArea.innerHTML = `<pre class="text-red-600">${escapeHtml(error)}</pre>`;
            } finally {
                updateAiButtonStates();
            }
        }

        runCodeBtn.addEventListener('click', runCode);
        runCustomBtn.addEventListener('click', runCustomInput);
        nextChallengeBtn.addEventListener('click', () => {
            if (currentChallengeData) handleSkipChallenge(currentChallengeData.id);
        });
        resetCodeBtn.addEventListener('click', () => {
            if (!currentChallengeData) return;
            const editorContentKey = `${LS_EDITOR_CONTENT_PREFIX}${currentChallengeData.id}`;
            localStorage.removeItem(editorContentKey);
            pendingEditorValue = currentChallengeData.starter_code || '';
            if (editor) editor.setValue(pendingEditorValue);
            if (autosaveStatus) autosaveStatus.textContent = 'Reset to starter';
        });
        retryChallengeBtn.addEventListener('click', () => {
            if (!currentChallengeData) return;
            const id = currentChallengeData.id;
            const solved = getSolvedChallengesData();
            delete solved[id];
            localStorage.setItem(LS_SOLVED_CHALLENGES, JSON.stringify(solved));

            const link = document.querySelector(`.challenge-link[data-challenge-id="${id}"]`);
            if (link) {
                link.classList.remove('passed');
                const tick = link.querySelector('.tick-mark');
                if (tick) tick.remove();
            }
            updateHomepageProgressTracker();
            loadChallenge(id);
        });
        skipChallengeBtn.addEventListener('click', () => {
            if (currentChallengeData) handleSkipChallenge(currentChallengeData.id);
        });

        updateHomepageProgressTracker();
    }
});
