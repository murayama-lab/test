/**
 * 逸脱管理システム - cGMP準拠
 * 医薬品製造における逸脱管理アプリケーション
 * 21 CFR Part 11準拠
 */

// ===============================================
// アプリケーション状態管理
// ===============================================
const App = {
    currentUser: null,
    deviations: [],
    auditLog: [],
    users: [
        { id: 'operator', password: 'pass123', name: '田中 太郎', role: 'operator', roleName: '製造担当者' },
        { id: 'supervisor', password: 'pass123', name: '鈴木 花子', role: 'supervisor', roleName: '製造責任者' },
        { id: 'qa_manager', password: 'pass123', name: '山田 次郎', role: 'qa_manager', roleName: 'QA責任者' }
    ],
    statusLabels: {
        draft: '下書き',
        submitted: '提出済み',
        investigating: '調査中',
        capa_planning: 'CAPA計画中',
        capa_implementing: 'CAPA実施中',
        pending_approval: '承認待ち',
        closed: '完了'
    },
    severityLabels: {
        critical: '重大',
        major: '中程度',
        minor: '軽微'
    }
};

// ===============================================
// 初期化
// ===============================================
document.addEventListener('DOMContentLoaded', () => {
    loadData();
    setupEventListeners();
    updateTime();
    setInterval(updateTime, 1000);
    generateDeviationNumber();

    // デモデータがない場合は生成
    if (App.deviations.length === 0) {
        generateDemoData();
    }
});

function loadData() {
    const deviations = localStorage.getItem('deviations');
    const auditLog = localStorage.getItem('auditLog');

    if (deviations) {
        App.deviations = JSON.parse(deviations);
    }
    if (auditLog) {
        App.auditLog = JSON.parse(auditLog);
    }
}

function saveData() {
    localStorage.setItem('deviations', JSON.stringify(App.deviations));
    localStorage.setItem('auditLog', JSON.stringify(App.auditLog));
}

function updateTime() {
    const now = new Date();
    const timeStr = now.toLocaleString('ja-JP', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });
    document.getElementById('current-time').textContent = timeStr;
}

// ===============================================
// イベントリスナー設定
// ===============================================
function setupEventListeners() {
    // ログインフォーム
    document.getElementById('login-form').addEventListener('submit', handleLogin);
    document.getElementById('logout-btn').addEventListener('click', handleLogout);

    // タブナビゲーション
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.addEventListener('click', () => switchTab(tab.dataset.tab));
    });

    // 逸脱フォーム
    document.getElementById('deviation-form').addEventListener('submit', handleDeviationSubmit);
    document.getElementById('save-draft-btn').addEventListener('click', handleSaveDraft);

    // フィルター
    document.getElementById('search-deviation').addEventListener('input', renderDeviationList);
    document.getElementById('filter-status').addEventListener('change', renderDeviationList);
    document.getElementById('filter-severity').addEventListener('change', renderDeviationList);

    // 監査証跡
    document.getElementById('search-audit').addEventListener('input', renderAuditLog);
    document.getElementById('audit-date-from').addEventListener('change', renderAuditLog);
    document.getElementById('audit-date-to').addEventListener('change', renderAuditLog);
    document.getElementById('export-audit-btn').addEventListener('click', exportAuditLog);

    // モーダル
    document.querySelectorAll('.modal-close, .modal-cancel').forEach(btn => {
        btn.addEventListener('click', closeAllModals);
    });

    // 電子署名フォーム
    document.getElementById('signature-form').addEventListener('submit', handleSignature);

    // CAPAフォーム
    document.getElementById('capa-form').addEventListener('submit', handleCAPASubmit);

    // レポート生成
    document.querySelectorAll('.generate-report-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const reportType = e.target.closest('.report-card').dataset.report;
            generateReport(reportType);
        });
    });

    // モーダル外クリックで閉じる
    document.querySelectorAll('.modal').forEach(modal => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                closeAllModals();
            }
        });
    });
}

// ===============================================
// 認証機能
// ===============================================
function handleLogin(e) {
    e.preventDefault();
    const userId = document.getElementById('login-user').value;
    const password = document.getElementById('login-password').value;

    const user = App.users.find(u => u.id === userId && u.password === password);

    if (user) {
        App.currentUser = user;
        addAuditEntry('ログイン', `ユーザー ${user.name} (${user.roleName}) がログインしました`);

        document.getElementById('current-user').textContent = `${user.name} (${user.roleName})`;
        document.getElementById('login-screen').classList.remove('active');
        document.getElementById('main-screen').classList.add('active');

        updateDashboard();
        renderDeviationList();
        renderPendingApprovals();
        renderAuditLog();
    } else {
        alert('ユーザーIDまたはパスワードが正しくありません');
        addAuditEntry('ログイン失敗', `ユーザーID: ${userId} でのログイン試行が失敗しました`);
    }
}

function handleLogout() {
    addAuditEntry('ログアウト', `ユーザー ${App.currentUser.name} がログアウトしました`);
    App.currentUser = null;

    document.getElementById('main-screen').classList.remove('active');
    document.getElementById('login-screen').classList.add('active');
    document.getElementById('login-form').reset();
}

// ===============================================
// タブ切り替え
// ===============================================
function switchTab(tabId) {
    document.querySelectorAll('.nav-tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.tab === tabId);
    });

    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.toggle('active', content.id === tabId);
    });

    // タブ切り替え時の更新
    if (tabId === 'dashboard') {
        updateDashboard();
    } else if (tabId === 'deviations') {
        renderDeviationList();
    } else if (tabId === 'new-deviation') {
        generateDeviationNumber();
    } else if (tabId === 'pending-approval') {
        renderPendingApprovals();
    } else if (tabId === 'audit-trail') {
        renderAuditLog();
    }
}

// ===============================================
// 逸脱番号生成
// ===============================================
function generateDeviationNumber() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const count = App.deviations.filter(d => {
        const devDate = new Date(d.createdAt);
        return devDate.getFullYear() === year && devDate.getMonth() === now.getMonth();
    }).length + 1;

    const number = `DEV-${year}${month}-${String(count).padStart(4, '0')}`;
    document.getElementById('dev-number').value = number;
    return number;
}

// ===============================================
// 逸脱登録
// ===============================================
function handleSaveDraft() {
    saveDeviation('draft');
}

function handleDeviationSubmit(e) {
    e.preventDefault();
    saveDeviation('submitted');
}

function saveDeviation(status) {
    const form = document.getElementById('deviation-form');

    const deviation = {
        id: generateId(),
        number: document.getElementById('dev-number').value,
        date: document.getElementById('dev-date').value,
        location: document.getElementById('dev-location').value,
        product: document.getElementById('dev-product').value,
        category: document.getElementById('dev-category').value,
        severity: document.getElementById('dev-severity').value,
        title: document.getElementById('dev-title').value,
        description: document.getElementById('dev-description').value,
        immediateAction: document.getElementById('dev-immediate-action').value,
        productImpact: document.getElementById('dev-product-impact').value,
        batchImpact: document.getElementById('dev-batch-impact').value,
        riskAssessment: document.getElementById('dev-risk-assessment').value,
        status: status,
        createdBy: App.currentUser.id,
        createdByName: App.currentUser.name,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        capa: null,
        signatures: [],
        history: [{
            action: status === 'draft' ? '下書き保存' : '逸脱報告提出',
            user: App.currentUser.name,
            timestamp: new Date().toISOString(),
            details: status === 'draft' ? '逸脱報告が下書きとして保存されました' : '逸脱報告が提出されました'
        }]
    };

    App.deviations.push(deviation);
    saveData();

    addAuditEntry(
        status === 'draft' ? '逸脱報告下書き保存' : '逸脱報告提出',
        `逸脱番号: ${deviation.number}, タイトル: ${deviation.title}`
    );

    form.reset();
    generateDeviationNumber();

    alert(status === 'draft' ? '下書きを保存しました' : '逸脱報告を提出しました');

    switchTab('deviations');
}

// ===============================================
// 逸脱一覧表示
// ===============================================
function renderDeviationList() {
    const container = document.getElementById('deviation-list');
    const searchTerm = document.getElementById('search-deviation').value.toLowerCase();
    const statusFilter = document.getElementById('filter-status').value;
    const severityFilter = document.getElementById('filter-severity').value;

    let filteredDeviations = App.deviations.filter(d => {
        const matchSearch = d.number.toLowerCase().includes(searchTerm) ||
                           d.title.toLowerCase().includes(searchTerm) ||
                           d.description.toLowerCase().includes(searchTerm);
        const matchStatus = !statusFilter || d.status === statusFilter;
        const matchSeverity = !severityFilter || d.severity === severityFilter;
        return matchSearch && matchStatus && matchSeverity;
    });

    // 新しい順にソート
    filteredDeviations.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    if (filteredDeviations.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">📋</div>
                <h3>逸脱データがありません</h3>
                <p>新規逸脱を登録してください</p>
            </div>
        `;
        return;
    }

    container.innerHTML = `
        <table class="deviation-table">
            <thead>
                <tr>
                    <th>逸脱番号</th>
                    <th>発生日時</th>
                    <th>タイトル</th>
                    <th>カテゴリ</th>
                    <th>重大度</th>
                    <th>ステータス</th>
                    <th>報告者</th>
                </tr>
            </thead>
            <tbody>
                ${filteredDeviations.map(d => `
                    <tr onclick="openDeviationDetail('${d.id}')">
                        <td><strong>${d.number}</strong></td>
                        <td>${formatDate(d.date)}</td>
                        <td>${escapeHtml(d.title)}</td>
                        <td>${d.category}</td>
                        <td><span class="severity-badge severity-${d.severity}">${App.severityLabels[d.severity]}</span></td>
                        <td><span class="status-badge status-${d.status}">${App.statusLabels[d.status]}</span></td>
                        <td>${d.createdByName}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

// ===============================================
// 逸脱詳細表示
// ===============================================
function openDeviationDetail(id) {
    const deviation = App.deviations.find(d => d.id === id);
    if (!deviation) return;

    const modal = document.getElementById('deviation-modal');
    const modalTitle = document.getElementById('modal-title');
    const modalBody = document.getElementById('modal-body');

    modalTitle.textContent = `${deviation.number} - ${deviation.title}`;

    const workflowSteps = getWorkflowSteps(deviation.status);

    modalBody.innerHTML = `
        <div class="workflow-steps">
            ${workflowSteps.map(step => `
                <div class="workflow-step ${step.class}">
                    <div class="step-icon">${step.icon}</div>
                    <div class="step-label">${step.label}</div>
                </div>
            `).join('')}
        </div>

        <div class="detail-section">
            <h4>基本情報</h4>
            <div class="detail-grid">
                <div class="detail-item">
                    <label>逸脱番号</label>
                    <span>${deviation.number}</span>
                </div>
                <div class="detail-item">
                    <label>発生日時</label>
                    <span>${formatDateTime(deviation.date)}</span>
                </div>
                <div class="detail-item">
                    <label>発生場所</label>
                    <span>${deviation.location}</span>
                </div>
                <div class="detail-item">
                    <label>関連製品</label>
                    <span>${deviation.product || '-'}</span>
                </div>
                <div class="detail-item">
                    <label>カテゴリ</label>
                    <span>${deviation.category}</span>
                </div>
                <div class="detail-item">
                    <label>重大度</label>
                    <span class="severity-badge severity-${deviation.severity}">${App.severityLabels[deviation.severity]}</span>
                </div>
                <div class="detail-item">
                    <label>ステータス</label>
                    <span class="status-badge status-${deviation.status}">${App.statusLabels[deviation.status]}</span>
                </div>
                <div class="detail-item">
                    <label>報告者</label>
                    <span>${deviation.createdByName}</span>
                </div>
            </div>
        </div>

        <div class="detail-section">
            <h4>逸脱詳細</h4>
            <div class="detail-text">${escapeHtml(deviation.description)}</div>
        </div>

        ${deviation.immediateAction ? `
            <div class="detail-section">
                <h4>応急処置</h4>
                <div class="detail-text">${escapeHtml(deviation.immediateAction)}</div>
            </div>
        ` : ''}

        <div class="detail-section">
            <h4>影響評価</h4>
            <div class="detail-grid">
                <div class="detail-item">
                    <label>製品への影響</label>
                    <span>${getImpactLabel(deviation.productImpact)}</span>
                </div>
                <div class="detail-item">
                    <label>影響ロット</label>
                    <span>${deviation.batchImpact || '-'}</span>
                </div>
            </div>
            ${deviation.riskAssessment ? `
                <div class="detail-text" style="margin-top: 15px;">${escapeHtml(deviation.riskAssessment)}</div>
            ` : ''}
        </div>

        ${deviation.capa ? renderCAPADetails(deviation.capa) : ''}

        ${renderSignatureHistory(deviation.signatures)}

        ${renderDeviationHistory(deviation.history)}

        <div class="action-buttons">
            ${getActionButtons(deviation)}
        </div>
    `;

    modal.classList.add('active');
}

function getWorkflowSteps(currentStatus) {
    const steps = [
        { id: 'submitted', label: '提出', icon: '📝' },
        { id: 'investigating', label: '調査', icon: '🔍' },
        { id: 'capa', label: 'CAPA', icon: '🔧' },
        { id: 'approval', label: '承認', icon: '✓' },
        { id: 'closed', label: '完了', icon: '✅' }
    ];

    const statusOrder = {
        draft: -1,
        submitted: 0,
        investigating: 1,
        capa_planning: 2,
        capa_implementing: 2,
        pending_approval: 3,
        closed: 4
    };

    const currentIndex = statusOrder[currentStatus];

    return steps.map((step, index) => {
        let stepClass = '';
        if (index < currentIndex) {
            stepClass = 'completed';
        } else if (index === currentIndex) {
            stepClass = 'active';
        }
        return { ...step, class: stepClass };
    });
}

function getImpactLabel(impact) {
    const labels = {
        none: '影響なし',
        potential: '潜在的影響あり',
        confirmed: '影響確認済み'
    };
    return labels[impact] || '-';
}

function renderCAPADetails(capa) {
    if (!capa) return '';

    return `
        <div class="detail-section">
            <h4>CAPA（是正措置・予防措置）</h4>
            <div class="detail-item" style="margin-bottom: 15px;">
                <label>根本原因</label>
                <div class="detail-text">${escapeHtml(capa.rootCause)}</div>
            </div>
            <div class="detail-item" style="margin-bottom: 15px;">
                <label>原因カテゴリ</label>
                <span>${getCauseCategory(capa.rootCauseCategory)}</span>
            </div>
            <div class="detail-item" style="margin-bottom: 15px;">
                <label>是正措置</label>
                <div class="detail-text">${escapeHtml(capa.correctiveAction)}</div>
                <p style="margin-top: 8px; color: var(--text-muted);">
                    担当: ${capa.caResponsible} | 期限: ${formatDate(capa.caDueDate)}
                    ${capa.caCompleted ? ' | <span style="color: var(--success-color);">完了</span>' : ''}
                </p>
            </div>
            <div class="detail-item" style="margin-bottom: 15px;">
                <label>予防措置</label>
                <div class="detail-text">${escapeHtml(capa.preventiveAction)}</div>
                <p style="margin-top: 8px; color: var(--text-muted);">
                    担当: ${capa.paResponsible} | 期限: ${formatDate(capa.paDueDate)}
                    ${capa.paCompleted ? ' | <span style="color: var(--success-color);">完了</span>' : ''}
                </p>
            </div>
            ${capa.effectivenessCriteria ? `
                <div class="detail-item">
                    <label>有効性評価基準</label>
                    <div class="detail-text">${escapeHtml(capa.effectivenessCriteria)}</div>
                    ${capa.effectivenessDate ? `<p style="margin-top: 8px; color: var(--text-muted);">評価予定日: ${formatDate(capa.effectivenessDate)}</p>` : ''}
                </div>
            ` : ''}
        </div>
    `;
}

function getCauseCategory(category) {
    const categories = {
        human_error: '人的エラー',
        equipment: '設備・機器',
        material: '原材料',
        method: '方法・手順',
        environment: '環境',
        measurement: '測定'
    };
    return categories[category] || category;
}

function renderSignatureHistory(signatures) {
    if (!signatures || signatures.length === 0) return '';

    return `
        <div class="detail-section signature-history">
            <h4>電子署名履歴</h4>
            ${signatures.map(sig => `
                <div class="signature-entry signature-${sig.reason}">
                    <div class="signature-icon">${sig.reason === 'approved' ? '✓' : sig.reason === 'rejected' ? '✗' : '👁'}</div>
                    <div class="signature-details">
                        <strong>${sig.userName} (${sig.userRole})</strong>
                        <span>${sig.reason === 'approved' ? '承認' : sig.reason === 'rejected' ? '却下' : 'レビュー完了'}${sig.comment ? `: ${sig.comment}` : ''}</span>
                    </div>
                    <div class="signature-timestamp">${formatDateTime(sig.timestamp)}</div>
                </div>
            `).join('')}
        </div>
    `;
}

function renderDeviationHistory(history) {
    if (!history || history.length === 0) return '';

    return `
        <div class="detail-section">
            <h4>変更履歴</h4>
            <div class="audit-log-container" style="max-height: 200px;">
                ${history.map(h => `
                    <div class="audit-entry">
                        <div class="audit-timestamp">${formatDateTime(h.timestamp)}</div>
                        <div class="audit-user">${h.user}</div>
                        <div class="audit-action">${h.action}: ${h.details}</div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function getActionButtons(deviation) {
    const buttons = [];
    const userRole = App.currentUser.role;

    // 調査開始ボタン（責任者以上）
    if (deviation.status === 'submitted' && (userRole === 'supervisor' || userRole === 'qa_manager')) {
        buttons.push(`<button class="btn btn-primary" onclick="startInvestigation('${deviation.id}')">調査開始</button>`);
    }

    // CAPA計画ボタン（調査中の場合）
    if (deviation.status === 'investigating' && (userRole === 'supervisor' || userRole === 'qa_manager')) {
        buttons.push(`<button class="btn btn-primary" onclick="openCAPAModal('${deviation.id}')">CAPA計画作成</button>`);
    }

    // CAPA実施完了ボタン
    if (deviation.status === 'capa_planning') {
        buttons.push(`<button class="btn btn-primary" onclick="startCAPAImplementation('${deviation.id}')">CAPA実施開始</button>`);
    }

    if (deviation.status === 'capa_implementing') {
        buttons.push(`<button class="btn btn-primary" onclick="completeCAPAImplementation('${deviation.id}')">CAPA実施完了</button>`);
    }

    // 承認ボタン（QA責任者のみ）
    if (deviation.status === 'pending_approval' && userRole === 'qa_manager') {
        buttons.push(`<button class="btn btn-success" onclick="openSignatureModal('${deviation.id}', 'approve')">承認</button>`);
        buttons.push(`<button class="btn btn-danger" onclick="openSignatureModal('${deviation.id}', 'reject')">却下</button>`);
    }

    // 閉じるボタン
    buttons.push(`<button class="btn btn-outline" onclick="closeAllModals()">閉じる</button>`);

    return buttons.join('');
}

// ===============================================
// ワークフロー操作
// ===============================================
function startInvestigation(id) {
    const deviation = App.deviations.find(d => d.id === id);
    if (!deviation) return;

    deviation.status = 'investigating';
    deviation.updatedAt = new Date().toISOString();
    deviation.history.push({
        action: '調査開始',
        user: App.currentUser.name,
        timestamp: new Date().toISOString(),
        details: '逸脱の調査が開始されました'
    });

    saveData();
    addAuditEntry('調査開始', `逸脱番号: ${deviation.number} の調査が開始されました`);

    closeAllModals();
    openDeviationDetail(id);
}

function openCAPAModal(deviationId) {
    document.getElementById('capa-deviation-id').value = deviationId;
    document.getElementById('capa-form').reset();
    document.getElementById('capa-modal').classList.add('active');
}

function handleCAPASubmit(e) {
    e.preventDefault();

    const deviationId = document.getElementById('capa-deviation-id').value;
    const deviation = App.deviations.find(d => d.id === deviationId);
    if (!deviation) return;

    deviation.capa = {
        rootCause: document.getElementById('root-cause').value,
        rootCauseCategory: document.getElementById('root-cause-category').value,
        correctiveAction: document.getElementById('corrective-action').value,
        caResponsible: document.getElementById('ca-responsible').value,
        caDueDate: document.getElementById('ca-due-date').value,
        caCompleted: false,
        preventiveAction: document.getElementById('preventive-action').value,
        paResponsible: document.getElementById('pa-responsible').value,
        paDueDate: document.getElementById('pa-due-date').value,
        paCompleted: false,
        effectivenessCriteria: document.getElementById('effectiveness-criteria').value,
        effectivenessDate: document.getElementById('effectiveness-date').value,
        createdAt: new Date().toISOString(),
        createdBy: App.currentUser.name
    };

    deviation.status = 'capa_planning';
    deviation.updatedAt = new Date().toISOString();
    deviation.history.push({
        action: 'CAPA計画作成',
        user: App.currentUser.name,
        timestamp: new Date().toISOString(),
        details: 'CAPAが計画されました'
    });

    saveData();
    addAuditEntry('CAPA計画作成', `逸脱番号: ${deviation.number} のCAPA計画が作成されました`);

    closeAllModals();
    openDeviationDetail(deviationId);
}

function startCAPAImplementation(id) {
    const deviation = App.deviations.find(d => d.id === id);
    if (!deviation) return;

    deviation.status = 'capa_implementing';
    deviation.updatedAt = new Date().toISOString();
    deviation.history.push({
        action: 'CAPA実施開始',
        user: App.currentUser.name,
        timestamp: new Date().toISOString(),
        details: 'CAPAの実施が開始されました'
    });

    saveData();
    addAuditEntry('CAPA実施開始', `逸脱番号: ${deviation.number} のCAPA実施が開始されました`);

    closeAllModals();
    openDeviationDetail(id);
}

function completeCAPAImplementation(id) {
    const deviation = App.deviations.find(d => d.id === id);
    if (!deviation) return;

    deviation.capa.caCompleted = true;
    deviation.capa.paCompleted = true;
    deviation.status = 'pending_approval';
    deviation.updatedAt = new Date().toISOString();
    deviation.history.push({
        action: 'CAPA実施完了',
        user: App.currentUser.name,
        timestamp: new Date().toISOString(),
        details: 'CAPAの実施が完了し、承認待ちになりました'
    });

    saveData();
    addAuditEntry('CAPA実施完了', `逸脱番号: ${deviation.number} のCAPA実施が完了しました`);

    closeAllModals();
    openDeviationDetail(id);
}

// ===============================================
// 電子署名
// ===============================================
let currentSignatureAction = null;
let currentSignatureDeviationId = null;

function openSignatureModal(deviationId, action) {
    currentSignatureDeviationId = deviationId;
    currentSignatureAction = action;

    const deviation = App.deviations.find(d => d.id === deviationId);
    document.getElementById('signature-action-text').textContent =
        `逸脱番号 ${deviation.number} を${action === 'approve' ? '承認' : '却下'}します。`;

    document.getElementById('sig-reason').value = action === 'approve' ? 'approved' : 'rejected';
    document.getElementById('sig-user').value = App.currentUser.id;
    document.getElementById('sig-password').value = '';
    document.getElementById('sig-comment').value = '';

    document.getElementById('signature-modal').classList.add('active');
}

function handleSignature(e) {
    e.preventDefault();

    const userId = document.getElementById('sig-user').value;
    const password = document.getElementById('sig-password').value;
    const reason = document.getElementById('sig-reason').value;
    const comment = document.getElementById('sig-comment').value;

    // 認証確認
    const user = App.users.find(u => u.id === userId && u.password === password);
    if (!user) {
        alert('ユーザーIDまたはパスワードが正しくありません');
        return;
    }

    if (user.id !== App.currentUser.id) {
        alert('現在ログイン中のユーザーで署名してください');
        return;
    }

    const deviation = App.deviations.find(d => d.id === currentSignatureDeviationId);
    if (!deviation) return;

    // 署名を追加
    deviation.signatures.push({
        userId: user.id,
        userName: user.name,
        userRole: user.roleName,
        reason: reason,
        comment: comment,
        timestamp: new Date().toISOString()
    });

    // ステータス更新
    if (reason === 'approved') {
        deviation.status = 'closed';
        deviation.closedAt = new Date().toISOString();
        deviation.history.push({
            action: '最終承認',
            user: user.name,
            timestamp: new Date().toISOString(),
            details: 'QA責任者による最終承認が完了しました'
        });
    } else {
        deviation.status = 'investigating';
        deviation.history.push({
            action: '却下',
            user: user.name,
            timestamp: new Date().toISOString(),
            details: `却下理由: ${comment || '記載なし'}`
        });
    }

    deviation.updatedAt = new Date().toISOString();

    saveData();
    addAuditEntry(
        reason === 'approved' ? '電子署名（承認）' : '電子署名（却下）',
        `逸脱番号: ${deviation.number}, 署名者: ${user.name}, コメント: ${comment || 'なし'}`
    );

    closeAllModals();

    if (reason === 'approved') {
        alert('逸脱がクローズされました');
    } else {
        alert('逸脱が却下され、調査に差し戻されました');
    }

    renderDeviationList();
    renderPendingApprovals();
    updateDashboard();
}

// ===============================================
// 承認待ち一覧
// ===============================================
function renderPendingApprovals() {
    const container = document.getElementById('pending-list');
    const pendingDeviations = App.deviations.filter(d => d.status === 'pending_approval');

    if (pendingDeviations.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">✅</div>
                <h3>承認待ちの逸脱はありません</h3>
            </div>
        `;
        return;
    }

    container.innerHTML = pendingDeviations.map(d => `
        <div class="pending-card">
            <div class="pending-header">
                <div class="pending-info">
                    <h3>${d.number}</h3>
                    <p>${escapeHtml(d.title)}</p>
                </div>
                <div class="pending-meta">
                    <span class="severity-badge severity-${d.severity}">${App.severityLabels[d.severity]}</span>
                    <p>提出日: ${formatDate(d.createdAt)}</p>
                </div>
            </div>
            <div class="pending-actions">
                <button class="btn btn-outline btn-sm" onclick="openDeviationDetail('${d.id}')">詳細</button>
                ${App.currentUser.role === 'qa_manager' ? `
                    <button class="btn btn-success btn-sm" onclick="openSignatureModal('${d.id}', 'approve')">承認</button>
                    <button class="btn btn-danger btn-sm" onclick="openSignatureModal('${d.id}', 'reject')">却下</button>
                ` : ''}
            </div>
        </div>
    `).join('');
}

// ===============================================
// ダッシュボード
// ===============================================
function updateDashboard() {
    // 統計値更新
    document.getElementById('stat-total').textContent = App.deviations.length;
    document.getElementById('stat-open').textContent = App.deviations.filter(d =>
        !['closed', 'draft'].includes(d.status)).length;
    document.getElementById('stat-pending').textContent = App.deviations.filter(d =>
        d.status === 'pending_approval').length;
    document.getElementById('stat-closed').textContent = App.deviations.filter(d =>
        d.status === 'closed').length;
    document.getElementById('stat-critical').textContent = App.deviations.filter(d =>
        d.severity === 'critical' && d.status !== 'closed').length;

    // 期限超過カウント
    const now = new Date();
    const overdueCount = App.deviations.filter(d => {
        if (d.status === 'closed' || !d.capa) return false;
        const caDue = new Date(d.capa.caDueDate);
        const paDue = new Date(d.capa.paDueDate);
        return (caDue < now && !d.capa.caCompleted) || (paDue < now && !d.capa.paCompleted);
    }).length;
    document.getElementById('stat-overdue').textContent = overdueCount;

    // 最近の逸脱
    renderRecentDeviations();

    // カテゴリ別集計
    renderCategoryChart();
}

function renderRecentDeviations() {
    const container = document.getElementById('recent-deviations');
    const recent = [...App.deviations]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 5);

    if (recent.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: var(--text-muted); padding: 20px;">逸脱データがありません</p>';
        return;
    }

    container.innerHTML = recent.map(d => `
        <div class="recent-item" onclick="switchTab('deviations'); openDeviationDetail('${d.id}')">
            <div class="recent-item-header">
                <span class="recent-item-number">${d.number}</span>
                <span class="recent-item-date">${formatDate(d.createdAt)}</span>
            </div>
            <div class="recent-item-title">${escapeHtml(d.title)}</div>
        </div>
    `).join('');
}

function renderCategoryChart() {
    const container = document.getElementById('category-chart');
    const categories = {};

    App.deviations.forEach(d => {
        categories[d.category] = (categories[d.category] || 0) + 1;
    });

    const maxCount = Math.max(...Object.values(categories), 1);

    if (Object.keys(categories).length === 0) {
        container.innerHTML = '<p style="text-align: center; color: var(--text-muted); padding: 20px;">データがありません</p>';
        return;
    }

    container.innerHTML = Object.entries(categories)
        .sort((a, b) => b[1] - a[1])
        .map(([category, count]) => `
            <div class="chart-bar">
                <div class="chart-label">${category}</div>
                <div class="chart-bar-track">
                    <div class="chart-bar-fill" style="width: ${(count / maxCount) * 100}%"></div>
                </div>
                <div class="chart-value">${count}</div>
            </div>
        `).join('');
}

// ===============================================
// 監査証跡
// ===============================================
function addAuditEntry(action, details) {
    const entry = {
        id: generateId(),
        timestamp: new Date().toISOString(),
        user: App.currentUser ? App.currentUser.name : 'システム',
        userId: App.currentUser ? App.currentUser.id : 'system',
        action: action,
        details: details,
        ipAddress: '127.0.0.1' // デモ用
    };

    App.auditLog.unshift(entry);
    saveData();
}

function renderAuditLog() {
    const container = document.getElementById('audit-log');
    const searchTerm = document.getElementById('search-audit').value.toLowerCase();
    const dateFrom = document.getElementById('audit-date-from').value;
    const dateTo = document.getElementById('audit-date-to').value;

    let filteredLog = App.auditLog.filter(entry => {
        const matchSearch = entry.action.toLowerCase().includes(searchTerm) ||
                           entry.details.toLowerCase().includes(searchTerm) ||
                           entry.user.toLowerCase().includes(searchTerm);

        let matchDate = true;
        const entryDate = new Date(entry.timestamp).toISOString().split('T')[0];
        if (dateFrom && entryDate < dateFrom) matchDate = false;
        if (dateTo && entryDate > dateTo) matchDate = false;

        return matchSearch && matchDate;
    });

    if (filteredLog.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">📝</div>
                <h3>監査証跡がありません</h3>
            </div>
        `;
        return;
    }

    container.innerHTML = filteredLog.map(entry => `
        <div class="audit-entry">
            <div class="audit-timestamp">${formatDateTime(entry.timestamp)}</div>
            <div class="audit-user">${entry.user}</div>
            <div class="audit-action"><strong>${entry.action}</strong>: ${escapeHtml(entry.details)}</div>
        </div>
    `).join('');
}

function exportAuditLog() {
    const csvContent = [
        ['タイムスタンプ', 'ユーザー', 'アクション', '詳細'].join(','),
        ...App.auditLog.map(entry =>
            [
                formatDateTime(entry.timestamp),
                entry.user,
                entry.action,
                `"${entry.details.replace(/"/g, '""')}"`
            ].join(',')
        )
    ].join('\n');

    const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `audit_log_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();

    addAuditEntry('監査証跡エクスポート', '監査証跡がCSVファイルとしてエクスポートされました');
}

// ===============================================
// レポート生成
// ===============================================
function generateReport(type) {
    const container = document.getElementById('report-output');
    let reportHtml = '';

    switch (type) {
        case 'monthly':
            reportHtml = generateMonthlyReport();
            break;
        case 'capa':
            reportHtml = generateCAPAReport();
            break;
        case 'trend':
            reportHtml = generateTrendReport();
            break;
        case 'audit':
            reportHtml = generateAuditReport();
            break;
    }

    container.innerHTML = reportHtml;
    addAuditEntry('レポート生成', `${type}レポートが生成されました`);
}

function generateMonthlyReport() {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthDeviations = App.deviations.filter(d => new Date(d.createdAt) >= monthStart);

    const bySeverity = { critical: 0, major: 0, minor: 0 };
    const byStatus = {};

    monthDeviations.forEach(d => {
        bySeverity[d.severity]++;
        byStatus[d.status] = (byStatus[d.status] || 0) + 1;
    });

    return `
        <div class="report-header">
            <h3>月次逸脱レポート</h3>
            <p>期間: ${now.getFullYear()}年${now.getMonth() + 1}月</p>
        </div>
        <div class="detail-grid" style="margin-bottom: 20px;">
            <div class="detail-item">
                <label>今月の逸脱件数</label>
                <span style="font-size: 2rem; color: var(--primary-color);">${monthDeviations.length}</span>
            </div>
            <div class="detail-item">
                <label>重大逸脱</label>
                <span style="font-size: 2rem; color: var(--danger-color);">${bySeverity.critical}</span>
            </div>
            <div class="detail-item">
                <label>中程度逸脱</label>
                <span style="font-size: 2rem; color: var(--warning-color);">${bySeverity.major}</span>
            </div>
            <div class="detail-item">
                <label>軽微逸脱</label>
                <span style="font-size: 2rem; color: var(--info-color);">${bySeverity.minor}</span>
            </div>
        </div>
        <h4>ステータス別内訳</h4>
        <table class="deviation-table" style="margin-top: 10px;">
            <thead>
                <tr><th>ステータス</th><th>件数</th></tr>
            </thead>
            <tbody>
                ${Object.entries(byStatus).map(([status, count]) => `
                    <tr><td>${App.statusLabels[status]}</td><td>${count}</td></tr>
                `).join('')}
            </tbody>
        </table>
    `;
}

function generateCAPAReport() {
    const withCAPA = App.deviations.filter(d => d.capa);
    const pending = withCAPA.filter(d => !d.capa.caCompleted || !d.capa.paCompleted);
    const completed = withCAPA.filter(d => d.capa.caCompleted && d.capa.paCompleted);

    return `
        <div class="report-header">
            <h3>CAPAステータスレポート</h3>
            <p>生成日時: ${formatDateTime(new Date().toISOString())}</p>
        </div>
        <div class="detail-grid" style="margin-bottom: 20px;">
            <div class="detail-item">
                <label>CAPA総数</label>
                <span style="font-size: 2rem;">${withCAPA.length}</span>
            </div>
            <div class="detail-item">
                <label>実施中</label>
                <span style="font-size: 2rem; color: var(--warning-color);">${pending.length}</span>
            </div>
            <div class="detail-item">
                <label>完了</label>
                <span style="font-size: 2rem; color: var(--success-color);">${completed.length}</span>
            </div>
        </div>
        <h4>実施中のCAPA一覧</h4>
        <table class="deviation-table" style="margin-top: 10px;">
            <thead>
                <tr><th>逸脱番号</th><th>是正措置期限</th><th>予防措置期限</th><th>担当者</th></tr>
            </thead>
            <tbody>
                ${pending.map(d => `
                    <tr>
                        <td>${d.number}</td>
                        <td>${formatDate(d.capa.caDueDate)} ${d.capa.caCompleted ? '(完了)' : ''}</td>
                        <td>${formatDate(d.capa.paDueDate)} ${d.capa.paCompleted ? '(完了)' : ''}</td>
                        <td>${d.capa.caResponsible}</td>
                    </tr>
                `).join('') || '<tr><td colspan="4" style="text-align: center;">該当なし</td></tr>'}
            </tbody>
        </table>
    `;
}

function generateTrendReport() {
    const categories = {};
    const rootCauses = {};

    App.deviations.forEach(d => {
        categories[d.category] = (categories[d.category] || 0) + 1;
        if (d.capa) {
            rootCauses[d.capa.rootCauseCategory] = (rootCauses[d.capa.rootCauseCategory] || 0) + 1;
        }
    });

    return `
        <div class="report-header">
            <h3>傾向分析レポート</h3>
            <p>生成日時: ${formatDateTime(new Date().toISOString())}</p>
        </div>
        <h4>逸脱カテゴリ別分析</h4>
        <table class="deviation-table" style="margin: 10px 0 20px;">
            <thead>
                <tr><th>カテゴリ</th><th>件数</th><th>割合</th></tr>
            </thead>
            <tbody>
                ${Object.entries(categories)
                    .sort((a, b) => b[1] - a[1])
                    .map(([cat, count]) => `
                        <tr>
                            <td>${cat}</td>
                            <td>${count}</td>
                            <td>${((count / App.deviations.length) * 100).toFixed(1)}%</td>
                        </tr>
                    `).join('')}
            </tbody>
        </table>
        <h4>根本原因カテゴリ別分析</h4>
        <table class="deviation-table" style="margin-top: 10px;">
            <thead>
                <tr><th>原因カテゴリ</th><th>件数</th></tr>
            </thead>
            <tbody>
                ${Object.entries(rootCauses)
                    .sort((a, b) => b[1] - a[1])
                    .map(([cause, count]) => `
                        <tr>
                            <td>${getCauseCategory(cause)}</td>
                            <td>${count}</td>
                        </tr>
                    `).join('') || '<tr><td colspan="2" style="text-align: center;">CAPAデータなし</td></tr>'}
            </tbody>
        </table>
    `;
}

function generateAuditReport() {
    const totalDeviations = App.deviations.length;
    const closedDeviations = App.deviations.filter(d => d.status === 'closed');
    const avgClosureTime = closedDeviations.length > 0
        ? closedDeviations.reduce((sum, d) => {
            const created = new Date(d.createdAt);
            const closed = new Date(d.closedAt || d.updatedAt);
            return sum + (closed - created) / (1000 * 60 * 60 * 24);
        }, 0) / closedDeviations.length
        : 0;

    return `
        <div class="report-header">
            <h3>監査用レポート</h3>
            <p>生成日時: ${formatDateTime(new Date().toISOString())}</p>
            <p>生成者: ${App.currentUser.name} (${App.currentUser.roleName})</p>
        </div>
        <div class="alert alert-info">
            本レポートは21 CFR Part 11準拠の逸脱管理システムより生成されました。
            すべての操作は監査証跡に記録されています。
        </div>
        <h4>サマリー</h4>
        <div class="detail-grid" style="margin: 15px 0;">
            <div class="detail-item">
                <label>総逸脱件数</label>
                <span>${totalDeviations}</span>
            </div>
            <div class="detail-item">
                <label>クローズ済み</label>
                <span>${closedDeviations.length}</span>
            </div>
            <div class="detail-item">
                <label>平均クローズ時間</label>
                <span>${avgClosureTime.toFixed(1)}日</span>
            </div>
            <div class="detail-item">
                <label>監査証跡件数</label>
                <span>${App.auditLog.length}</span>
            </div>
        </div>
        <h4>重大逸脱一覧</h4>
        <table class="deviation-table" style="margin-top: 10px;">
            <thead>
                <tr><th>逸脱番号</th><th>タイトル</th><th>ステータス</th><th>報告日</th></tr>
            </thead>
            <tbody>
                ${App.deviations
                    .filter(d => d.severity === 'critical')
                    .map(d => `
                        <tr>
                            <td>${d.number}</td>
                            <td>${escapeHtml(d.title)}</td>
                            <td>${App.statusLabels[d.status]}</td>
                            <td>${formatDate(d.createdAt)}</td>
                        </tr>
                    `).join('') || '<tr><td colspan="4" style="text-align: center;">該当なし</td></tr>'}
            </tbody>
        </table>
    `;
}

// ===============================================
// モーダル制御
// ===============================================
function closeAllModals() {
    document.querySelectorAll('.modal').forEach(modal => {
        modal.classList.remove('active');
    });
}

// ===============================================
// ユーティリティ関数
// ===============================================
function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function formatDate(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleDateString('ja-JP');
}

function formatDateTime(dateStr) {
    if (!dateStr) return '-';
    const date = new Date(dateStr);
    return date.toLocaleString('ja-JP');
}

function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// ===============================================
// デモデータ生成
// ===============================================
function generateDemoData() {
    const demoDeviations = [
        {
            id: generateId(),
            number: 'DEV-202501-0001',
            date: '2025-01-10T09:30:00',
            location: '製造エリアA',
            product: 'Product-X Lot: PX-2025-001',
            category: '手順逸脱',
            severity: 'major',
            title: '製造工程における温度逸脱',
            description: '製造工程中、反応槽の温度が規定範囲（50±2°C）を超え、53°Cに達した。\n温度制御システムの警報により発見。\nオペレーター：佐藤\n発見時刻：09:25',
            immediateAction: '直ちに冷却水バルブを開放し、温度を規定範囲内に戻した。製造を一時停止。',
            productImpact: 'potential',
            batchImpact: 'PX-2025-001',
            riskAssessment: '製品品質への影響を評価中。温度超過時間は約5分間。',
            status: 'investigating',
            createdBy: 'operator',
            createdByName: '田中 太郎',
            createdAt: '2025-01-10T10:00:00',
            updatedAt: '2025-01-10T14:00:00',
            capa: null,
            signatures: [],
            history: [
                { action: '逸脱報告提出', user: '田中 太郎', timestamp: '2025-01-10T10:00:00', details: '逸脱報告が提出されました' },
                { action: '調査開始', user: '鈴木 花子', timestamp: '2025-01-10T14:00:00', details: '逸脱の調査が開始されました' }
            ]
        },
        {
            id: generateId(),
            number: 'DEV-202501-0002',
            date: '2025-01-08T14:15:00',
            location: '品質試験室',
            product: 'Product-Y Lot: PY-2025-003',
            category: '規格逸脱',
            severity: 'critical',
            title: '溶出試験規格外結果',
            description: '溶出試験において、45分時点での溶出率が規格値（80%以上）を下回り、72%であった。\n試験担当：品質管理課 高橋\n試験装置：溶出試験機 DT-002',
            immediateAction: '該当ロットを隔離。再試験の準備を開始。',
            productImpact: 'confirmed',
            batchImpact: 'PY-2025-003',
            riskAssessment: '製品の有効性に影響する可能性あり。出荷判定保留。',
            status: 'capa_implementing',
            createdBy: 'operator',
            createdByName: '田中 太郎',
            createdAt: '2025-01-08T15:00:00',
            updatedAt: '2025-01-12T10:00:00',
            capa: {
                rootCause: '原料の粒度分布が規格上限に近かったため、溶出速度が低下した可能性が高い。\n受入試験では合格していたが、粒度分布のばらつきが大きかった。',
                rootCauseCategory: 'material',
                correctiveAction: '該当ロットの原料について詳細な粒度分析を実施。必要に応じて再粉砕を検討。',
                caResponsible: '製造課 山本',
                caDueDate: '2025-01-20',
                caCompleted: false,
                preventiveAction: '原料受入試験の粒度規格を見直し。粒度分布の上限を厳格化する。',
                paResponsible: '品質保証課 鈴木',
                paDueDate: '2025-02-15',
                paCompleted: false,
                effectivenessCriteria: '変更後の規格で受け入れた原料を使用した3ロット連続で溶出試験合格',
                effectivenessDate: '2025-03-31',
                createdAt: '2025-01-11T09:00:00',
                createdBy: '鈴木 花子'
            },
            signatures: [],
            history: [
                { action: '逸脱報告提出', user: '田中 太郎', timestamp: '2025-01-08T15:00:00', details: '逸脱報告が提出されました' },
                { action: '調査開始', user: '鈴木 花子', timestamp: '2025-01-09T09:00:00', details: '逸脱の調査が開始されました' },
                { action: 'CAPA計画作成', user: '鈴木 花子', timestamp: '2025-01-11T09:00:00', details: 'CAPAが計画されました' },
                { action: 'CAPA実施開始', user: '鈴木 花子', timestamp: '2025-01-12T10:00:00', details: 'CAPAの実施が開始されました' }
            ]
        },
        {
            id: generateId(),
            number: 'DEV-202501-0003',
            date: '2025-01-05T08:00:00',
            location: '包装エリア',
            product: 'Product-Z Lot: PZ-2024-050',
            category: '設備故障',
            severity: 'minor',
            title: 'ラベラー一時停止',
            description: 'ラベリング工程中、ラベラーが突然停止した。\nエラーコード：E-205（センサー異常）\n影響範囲：約50個のラベル貼付が未完了',
            immediateAction: 'センサーの清掃を実施。装置を再起動し正常動作を確認。',
            productImpact: 'none',
            batchImpact: '',
            riskAssessment: '製品品質への影響なし。ラベル貼付は正常に完了。',
            status: 'closed',
            createdBy: 'operator',
            createdByName: '田中 太郎',
            createdAt: '2025-01-05T09:00:00',
            updatedAt: '2025-01-07T16:00:00',
            closedAt: '2025-01-07T16:00:00',
            capa: {
                rootCause: 'センサー部分にラベル糊が付着し、検出精度が低下していた。日常点検項目にセンサー清掃が含まれていなかった。',
                rootCauseCategory: 'method',
                correctiveAction: 'センサー部分の清掃を実施。',
                caResponsible: '包装課 木村',
                caDueDate: '2025-01-06',
                caCompleted: true,
                preventiveAction: '日常点検チェックリストにセンサー清掃項目を追加。',
                paResponsible: '包装課 木村',
                paDueDate: '2025-01-10',
                paCompleted: true,
                effectivenessCriteria: '1ヶ月間、同様のエラーが発生しないこと',
                effectivenessDate: '2025-02-10',
                createdAt: '2025-01-06T10:00:00',
                createdBy: '鈴木 花子'
            },
            signatures: [
                {
                    userId: 'qa_manager',
                    userName: '山田 次郎',
                    userRole: 'QA責任者',
                    reason: 'approved',
                    comment: '是正措置の実施を確認。予防措置も適切。',
                    timestamp: '2025-01-07T16:00:00'
                }
            ],
            history: [
                { action: '逸脱報告提出', user: '田中 太郎', timestamp: '2025-01-05T09:00:00', details: '逸脱報告が提出されました' },
                { action: '調査開始', user: '鈴木 花子', timestamp: '2025-01-05T10:00:00', details: '逸脱の調査が開始されました' },
                { action: 'CAPA計画作成', user: '鈴木 花子', timestamp: '2025-01-06T10:00:00', details: 'CAPAが計画されました' },
                { action: 'CAPA実施完了', user: '鈴木 花子', timestamp: '2025-01-07T14:00:00', details: 'CAPAの実施が完了しました' },
                { action: '最終承認', user: '山田 次郎', timestamp: '2025-01-07T16:00:00', details: 'QA責任者による最終承認が完了しました' }
            ]
        },
        {
            id: generateId(),
            number: 'DEV-202501-0004',
            date: '2025-01-12T11:00:00',
            location: '原材料倉庫',
            product: '',
            category: '環境逸脱',
            severity: 'major',
            title: '原材料倉庫温度逸脱',
            description: '原材料倉庫の温度モニタリングで、温度が規定範囲（15-25°C）を超え、27°Cに達していることが判明。\n空調システムの不具合が原因と推定。\n影響を受けた可能性のある原材料を調査中。',
            immediateAction: '緊急空調メンテナンスを手配。該当エリアの原材料を別の保管エリアに移動。',
            productImpact: 'potential',
            batchImpact: '複数ロット調査中',
            riskAssessment: '温度感受性のある原材料への影響を評価中。',
            status: 'pending_approval',
            createdBy: 'operator',
            createdByName: '田中 太郎',
            createdAt: '2025-01-12T11:30:00',
            updatedAt: '2025-01-14T15:00:00',
            capa: {
                rootCause: '空調システムのコンプレッサーが故障。定期メンテナンス時期を過ぎていた。',
                rootCauseCategory: 'equipment',
                correctiveAction: 'コンプレッサーの交換を実施。影響を受けた原材料の品質確認試験を実施。',
                caResponsible: '設備課 中村',
                caDueDate: '2025-01-15',
                caCompleted: true,
                preventiveAction: '空調設備の予防保全スケジュールを見直し。温度逸脱時のアラート通知システムを導入。',
                paResponsible: '設備課 中村',
                paDueDate: '2025-01-31',
                paCompleted: true,
                effectivenessCriteria: '3ヶ月間、温度逸脱が発生しないこと',
                effectivenessDate: '2025-04-30',
                createdAt: '2025-01-13T09:00:00',
                createdBy: '鈴木 花子'
            },
            signatures: [],
            history: [
                { action: '逸脱報告提出', user: '田中 太郎', timestamp: '2025-01-12T11:30:00', details: '逸脱報告が提出されました' },
                { action: '調査開始', user: '鈴木 花子', timestamp: '2025-01-12T14:00:00', details: '逸脱の調査が開始されました' },
                { action: 'CAPA計画作成', user: '鈴木 花子', timestamp: '2025-01-13T09:00:00', details: 'CAPAが計画されました' },
                { action: 'CAPA実施完了', user: '鈴木 花子', timestamp: '2025-01-14T15:00:00', details: 'CAPAの実施が完了し、承認待ちになりました' }
            ]
        }
    ];

    App.deviations = demoDeviations;

    // デモ用監査証跡
    App.auditLog = [
        { id: generateId(), timestamp: '2025-01-14T15:00:00', user: '鈴木 花子', userId: 'supervisor', action: 'CAPA実施完了', details: '逸脱番号: DEV-202501-0004 のCAPA実施が完了しました', ipAddress: '127.0.0.1' },
        { id: generateId(), timestamp: '2025-01-13T09:00:00', user: '鈴木 花子', userId: 'supervisor', action: 'CAPA計画作成', details: '逸脱番号: DEV-202501-0004 のCAPA計画が作成されました', ipAddress: '127.0.0.1' },
        { id: generateId(), timestamp: '2025-01-12T14:00:00', user: '鈴木 花子', userId: 'supervisor', action: '調査開始', details: '逸脱番号: DEV-202501-0004 の調査が開始されました', ipAddress: '127.0.0.1' },
        { id: generateId(), timestamp: '2025-01-12T11:30:00', user: '田中 太郎', userId: 'operator', action: '逸脱報告提出', details: '逸脱番号: DEV-202501-0004, タイトル: 原材料倉庫温度逸脱', ipAddress: '127.0.0.1' },
        { id: generateId(), timestamp: '2025-01-12T10:00:00', user: '鈴木 花子', userId: 'supervisor', action: 'CAPA実施開始', details: '逸脱番号: DEV-202501-0002 のCAPA実施が開始されました', ipAddress: '127.0.0.1' },
        { id: generateId(), timestamp: '2025-01-10T14:00:00', user: '鈴木 花子', userId: 'supervisor', action: '調査開始', details: '逸脱番号: DEV-202501-0001 の調査が開始されました', ipAddress: '127.0.0.1' },
        { id: generateId(), timestamp: '2025-01-10T10:00:00', user: '田中 太郎', userId: 'operator', action: '逸脱報告提出', details: '逸脱番号: DEV-202501-0001, タイトル: 製造工程における温度逸脱', ipAddress: '127.0.0.1' },
        { id: generateId(), timestamp: '2025-01-07T16:00:00', user: '山田 次郎', userId: 'qa_manager', action: '電子署名（承認）', details: '逸脱番号: DEV-202501-0003, 署名者: 山田 次郎, コメント: 是正措置の実施を確認。予防措置も適切。', ipAddress: '127.0.0.1' },
        { id: generateId(), timestamp: '2025-01-05T09:00:00', user: '田中 太郎', userId: 'operator', action: '逸脱報告提出', details: '逸脱番号: DEV-202501-0003, タイトル: ラベラー一時停止', ipAddress: '127.0.0.1' }
    ];

    saveData();
}
