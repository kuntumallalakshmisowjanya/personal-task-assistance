const state = {
  user: null, tasks: [], events: [], pendingActions: [], dashboard: {},
  view: 'dashboard', theme: localStorage.getItem('taskpilot-theme') || 'light',
  authMode: 'login', calendarMode: 'month', calendarDate: new Date(),
  googleConnected: false, googleConfigured: false, activeProposal: null,
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const escapeHtml = (value = '') => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const localDate = (date = new Date()) => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};
const formatDate = (value, options = { month: 'short', day: 'numeric', year: undefined }) => {
  if (!value) return 'No due date';
  const parsed = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString(undefined, options);
};
const formatTime = value => {
  if (!value) return '';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '' : parsed.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};
const titleCase = value => String(value || '').replace(/\b\w/g, char => char.toUpperCase());

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (!['GET', 'HEAD'].includes((options.method || 'GET').toUpperCase())) {
    headers['X-CSRF-Token'] = window.APP_CSRF_TOKEN || '';
  }
  const response = await fetch(path, { ...options, headers, credentials: 'same-origin' });
  let data;
  try { data = await response.json(); } catch { data = {}; }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

function toast(message, error = false) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.toggle('error', error);
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 3600);
}

async function loadData() {
  const data = await api('/api/me');
  window.APP_CSRF_TOKEN = data.csrf_token;
  state.user = data.user;
  state.tasks = data.tasks;
  state.events = data.events;
  state.pendingActions = data.pending_actions;
  state.dashboard = data.dashboard;
  $('#auth-screen').classList.add('hidden');
  $('#application').classList.remove('hidden');
  $('#profile-name').textContent = state.user.name;
  $('#avatar').textContent = state.user.name.slice(0, 1).toUpperCase();
  $('#top-avatar').textContent = state.user.name.slice(0, 1).toUpperCase();
  $('#header-date').textContent = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
  $('#nav-pending').textContent = state.dashboard.pending;
  document.body.classList.toggle('dark', state.theme === 'dark');
  await loadGoogleStatus();
  renderAll();
}

async function loadGoogleStatus() {
  try {
    const data = await api('/api/calendar/google/status');
    state.googleConnected = data.connected;
    state.googleConfigured = data.configured;
  } catch (error) {
    state.googleConnected = false;
    state.googleConfigured = false;
  }
}

function showAuth(mode = 'login') {
  state.authMode = mode;
  const registering = mode === 'register';
  $('#auth-title').textContent = registering ? 'Create your account' : 'Welcome back';
  $('#auth-subtitle').textContent = registering ? 'A calmer way to plan starts here.' : 'Pick up where you left off.';
  $('#name-field').classList.toggle('hidden', !registering);
  $('#auth-submit').innerHTML = registering ? 'Create account <span>→</span>' : 'Sign in <span>→</span>';
  $('#auth-toggle-label').textContent = registering ? 'Already have an account?' : 'New to TaskPilot AI?';
  $('#auth-toggle').textContent = registering ? 'Sign in' : 'Create an account';
  $('#auth-form').elements.password.autocomplete = registering ? 'new-password' : 'current-password';
}

$('#auth-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const body = Object.fromEntries(form.entries());
  try {
    await api(state.authMode === 'register' ? '/api/auth/register' : '/api/auth/login', {
      method: 'POST', body: JSON.stringify(body),
    });
    await loadData();
    toast(`Welcome${state.authMode === 'register' ? ' to TaskPilot AI' : ' back'}!`);
  } catch (error) { toast(error.message, true); }
});

$('#auth-toggle').addEventListener('click', () => showAuth(state.authMode === 'login' ? 'register' : 'login'));
$('#demo-login').addEventListener('click', async () => {
  try {
    await api('/api/auth/login', {
      method: 'POST', body: JSON.stringify({ email: 'demo@example.com', password: 'demo1234' }),
    });
    await loadData();
    toast('You’re viewing the demo workspace.');
  } catch (error) { toast(error.message, true); }
});

function renderAll() {
  renderDashboard();
  renderTasks();
  renderCompleted();
  renderCalendar();
  renderAssistant();
  renderSettings();
  showView(state.view);
}

function showView(view) {
  state.view = view;
  $$('.view-panel').forEach(panel => panel.classList.toggle('active', panel.id === `view-${view}`));
  $$('.nav-link[data-view]').forEach(link => link.classList.toggle('active', link.dataset.view === view));
  const labels = { dashboard: 'Overview', tasks: 'My tasks', calendar: 'Calendar', assistant: 'AI assistant', completed: 'Completed tasks', settings: 'Settings' };
  $('#page-crumb').textContent = labels[view] || 'Overview';
  $('#sidebar').classList.remove('open');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

$$('[data-view]').forEach(link => link.addEventListener('click', event => {
  event.preventDefault();
  showView(link.dataset.view);
}));

function taskRow(task, compact = false) {
  const completed = task.status === 'completed';
  return `<div class="task-row ${completed ? 'completed' : ''}">
    <button class="check-button" data-task-toggle="${task.id}" aria-label="${completed ? 'Reopen' : 'Complete'} ${escapeHtml(task.title)}">${completed ? '✓' : ''}</button>
    <div class="task-row-main"><div class="task-row-title">${escapeHtml(task.title)}</div>
      <div class="task-meta"><span class="priority ${task.priority.toLowerCase()}">${escapeHtml(task.priority)}</span>
      ${task.due_date ? `<span>◷ ${escapeHtml(formatDate(task.due_date))}</span>` : ''}
      ${!compact && task.category ? `<span>${escapeHtml(task.category)}</span>` : ''}</div>
    </div>
    ${!compact ? `<button class="mini-button" data-task-edit="${task.id}" title="Edit task">✎</button>` : ''}
  </div>`;
}

function renderDashboard() {
  const d = state.dashboard;
  const todayEvents = (d.today_events || []).sort((a, b) => a.start_time.localeCompare(b.start_time));
  const pending = state.tasks.filter(task => task.status === 'pending')
    .sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999')).slice(0, 5);
  $('#view-dashboard').innerHTML = `
    <div class="welcome-banner">
      <div><span class="eyebrow">YOUR DAY, WITH A LITTLE MORE CLARITY</span>
        <h1>Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${escapeHtml(state.user.name.split(' ')[0])} <span>✦</span></h1>
        <p>Small steps add up. Let’s make today feel a little lighter.</p>
        <button class="button" data-action="new-task">+ Add a task <span>→</span></button>
      </div>
      <div class="banner-art"><div class="banner-blob"></div><span class="banner-star one">✦</span><span class="banner-star two">✧</span><div class="banner-check">✓</div></div>
    </div>
    <div class="stats-grid">
      <article class="stat-card"><span class="stat-icon">☷</span><div><div class="stat-value">${d.total || 0}</div><div class="stat-label">Total tasks</div></div></article>
      <article class="stat-card"><span class="stat-icon green">✓</span><div><div class="stat-value">${d.completed || 0}</div><div class="stat-label">Completed</div></div></article>
      <article class="stat-card"><span class="stat-icon orange">◷</span><div><div class="stat-value">${d.pending || 0}</div><div class="stat-label">Still to do</div></div></article>
      <article class="stat-card"><span class="stat-icon red">!</span><div><div class="stat-value">${d.overdue || 0}</div><div class="stat-label">Overdue</div></div></article>
    </div>
    <div class="dashboard-grid">
      <section class="panel-card">
        <div class="panel-title"><div><h3>Your next steps</h3><p>A little progress, one task at a time</p></div><button class="small-link" data-view="tasks">View all →</button></div>
        <div class="task-list">${pending.length ? pending.map(task => taskRow(task, true)).join('') : '<div class="empty-state"><span>✦</span>You’re all caught up. Enjoy the breathing room.</div>'}</div>
      </section>
      <section class="panel-card">
        <div class="panel-title"><div><h3>Weekly progress</h3><p>Every completed task counts</p></div></div>
        <div class="progress-ring" style="--progress:${d.completion_percent || 0}%"><div class="progress-copy"><strong>${d.completion_percent || 0}%</strong><small>completed</small></div></div>
        <div class="progress-caption">${d.completed || 0} of ${d.total || 0} tasks completed</div>
        <div class="today-events-heading">Today’s schedule <button class="small-link" data-view="calendar">Calendar →</button></div>
        ${todayEvents.length ? todayEvents.map(event => `<div class="today-event"><span class="event-time">${escapeHtml(formatTime(event.start_time))}</span><span class="event-line"></span><span><span class="event-title">${escapeHtml(event.title)}</span><span class="event-description">${escapeHtml(event.description || 'Calendar event')}</span></span></div>`).join('') : '<div class="empty-state">Nothing scheduled today.</div>'}
      </section>
    </div>`;
  bindNavigationLinks($('#view-dashboard'));
  $$('[data-action="new-task"]', $('#view-dashboard')).forEach(button => button.addEventListener('click', () => {
    showView('tasks'); $('#task-form').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }));
  bindTaskToggles($('#view-dashboard'));
}

function bindNavigationLinks(root = document) {
  $$('[data-view]', root).forEach(button => button.addEventListener('click', () => showView(button.dataset.view)));
}

function renderTasks() {
  const tasks = state.tasks.filter(task => task.status === 'pending');
  $('#view-tasks').innerHTML = `
    <div class="page-heading"><div><span class="eyebrow">STAY ON TOP OF THINGS</span><h1>My tasks</h1><p>${tasks.length} things on your plate. You’ve got this.</p></div>
      <div class="heading-actions"><button class="button button-primary" id="toggle-task-form">+ New task</button><button class="button button-quiet" data-view="assistant">✳ Ask AI</button></div>
    </div>
    <form id="task-form" class="content-card inline-form hidden">
      <div class="inline-form-head"><h3 id="task-form-title">Create a task proposal</h3><button class="mini-button" type="button" data-close-form="task-form">×</button></div>
      <input type="hidden" name="entity_id">
      <div class="form-grid">
        <label class="form-field span-two">Task title<input name="title" maxlength="160" required placeholder="What needs to get done?"></label>
        <label class="form-field span-two">Description<textarea name="description" maxlength="3000" placeholder="Add a few helpful details"></textarea></label>
        <label class="form-field">Priority<select name="priority"><option>High</option><option selected>Medium</option><option>Low</option></select></label>
        <label class="form-field">Category<input name="category" maxlength="60" value="Personal"></label>
        <label class="form-field">Due date<input name="due_date" type="date"></label>
      </div>
      <div class="form-actions"><button type="button" class="button button-quiet" data-close-form="task-form">Cancel</button><button class="button button-primary" type="submit">Review proposal →</button></div>
    </form>
    <div class="toolbar"><input id="task-search" class="search-input" placeholder="⌕  Search tasks..."><select id="task-priority-filter" class="filter-select"><option value="">All priorities</option><option>High</option><option>Medium</option><option>Low</option></select><select id="task-category-filter" class="filter-select"><option value="">All categories</option>${[...new Set(tasks.map(task => task.category))].map(category => `<option>${escapeHtml(category)}</option>`).join('')}</select></div>
    <div id="task-table" class="content-card"></div>`;
  $('#toggle-task-form').addEventListener('click', () => {
    $('#task-form').classList.remove('hidden');
    $('#task-form-title').textContent = 'Create a task proposal';
    $('#task-form').reset();
    $('#task-form').elements.entity_id.value = '';
  });
  $('#task-form').addEventListener('submit', submitTaskForm);
  $$('[data-close-form="task-form"]').forEach(button => button.addEventListener('click', () => $('#task-form').classList.add('hidden')));
  $('#task-search').addEventListener('input', drawTaskTable);
  $('#task-priority-filter').addEventListener('change', drawTaskTable);
  $('#task-category-filter').addEventListener('change', drawTaskTable);
  drawTaskTable();
  bindTaskToggles($('#view-tasks'));
  bindNavigationLinks($('#view-tasks'));
}

function drawTaskTable() {
  const query = ($('#task-search')?.value || '').toLowerCase();
  const priority = $('#task-priority-filter')?.value || '';
  const category = $('#task-category-filter')?.value || '';
  const filtered = state.tasks.filter(task => task.status === 'pending'
    && (!query || `${task.title} ${task.description}`.toLowerCase().includes(query))
    && (!priority || task.priority === priority)
    && (!category || task.category === category));
  const table = $('#task-table');
  if (!table) return;
  table.innerHTML = filtered.length ? `
    <div class="table-head"><span>Task</span><span>Category</span><span>Priority</span><span>Due date</span><span></span></div>
    ${filtered.map(task => `<div class="table-row">
      <div><div class="table-title">${escapeHtml(task.title)}</div><div class="table-description">${escapeHtml(task.description || 'No description')}</div></div>
      <span class="category-chip">${escapeHtml(task.category)}</span><span class="priority ${task.priority.toLowerCase()}">${escapeHtml(task.priority)}</span>
      <span class="muted">${escapeHtml(formatDate(task.due_date))}</span>
      <div class="row-actions"><button class="mini-button" data-task-toggle="${task.id}" title="Complete task">✓</button><button class="mini-button" data-task-edit="${task.id}" title="Edit task">✎</button><button class="mini-button" data-task-delete="${task.id}" title="Delete task">×</button></div>
    </div>`).join('')}` : '<div class="empty-state"><span>✦</span>No tasks match that view. Add a task when you’re ready.</div>';
  bindTaskToggles(table);
  $$('[data-task-edit]', table).forEach(button => button.addEventListener('click', () => editTask(Number(button.dataset.taskEdit))));
  $$('[data-task-delete]', table).forEach(button => button.addEventListener('click', () => deleteItem('task', Number(button.dataset.taskDelete))));
}

function editTask(id) {
  const task = state.tasks.find(item => item.id === id);
  if (!task) return;
  showView('tasks');
  const form = $('#task-form');
  form.classList.remove('hidden');
  $('#task-form-title').textContent = 'Review task changes';
  form.elements.entity_id.value = task.id;
  form.elements.title.value = task.title;
  form.elements.description.value = task.description;
  form.elements.priority.value = task.priority;
  form.elements.category.value = task.category;
  form.elements.due_date.value = task.due_date || '';
  form.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function submitTaskForm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());
  const entityId = values.entity_id;
  delete values.entity_id;
  const proposed = { ...values, due_date: values.due_date || null, status: 'pending' };
  try {
    const result = await api('/api/actions', {
      method: 'POST',
      body: JSON.stringify({ action_type: entityId ? 'update' : 'create', entity_type: 'task', entity_id: entityId || null, proposed }),
    });
    form.classList.add('hidden');
    form.reset();
    openConfirmation(result.action);
  } catch (error) { toast(error.message, true); }
}

function bindTaskToggles(root = document) {
  $$('[data-task-toggle]', root).forEach(button => button.addEventListener('click', async () => {
    const task = state.tasks.find(item => item.id === Number(button.dataset.taskToggle));
    if (!task) return;
    const proposed = { title: task.title, description: task.description, priority: task.priority,
      category: task.category, due_date: task.due_date, status: task.status === 'completed' ? 'pending' : 'completed' };
    try {
      const result = await api('/api/actions', {
        method: 'POST', body: JSON.stringify({ action_type: 'update', entity_type: 'task', entity_id: task.id, proposed }),
      });
      openConfirmation(result.action);
    } catch (error) { toast(error.message, true); }
  }));
}

async function deleteItem(entityType, id) {
  try {
    const result = await api('/api/actions', {
      method: 'POST', body: JSON.stringify({ action_type: 'delete', entity_type: entityType, entity_id: id }),
    });
    openConfirmation(result.action);
  } catch (error) { toast(error.message, true); }
}

function renderCompleted() {
  const tasks = state.tasks.filter(task => task.status === 'completed');
  $('#view-completed').innerHTML = `
    <div class="page-heading"><div><span class="eyebrow">LOOK HOW FAR YOU’VE COME</span><h1>Completed tasks</h1><p>${tasks.length} wins, big and small.</p></div><button class="button button-quiet" data-view="tasks">← Back to tasks</button></div>
    <div class="content-card">${tasks.length ? tasks.map(task => `<div class="table-row">
      <div><div class="table-title">${escapeHtml(task.title)}</div><div class="table-description">${escapeHtml(task.description || 'Completed task')}</div></div>
      <span class="status-pill done">Completed</span><span class="priority ${task.priority.toLowerCase()}">${escapeHtml(task.priority)}</span>
      <span class="muted">${escapeHtml(formatDate(task.due_date))}</span>
      <div class="row-actions"><button class="mini-button" data-task-toggle="${task.id}" title="Reopen task">↶</button><button class="mini-button" data-task-delete="${task.id}" title="Delete task">×</button></div>
    </div>`).join('') : '<div class="empty-state"><span>✓</span>Your finished tasks will show up here.</div>'}</div>`;
  bindTaskToggles($('#view-completed'));
  $$('[data-task-delete]', $('#view-completed')).forEach(button => button.addEventListener('click', () => deleteItem('task', Number(button.dataset.taskDelete))));
  bindNavigationLinks($('#view-completed'));
}

function renderCalendar() {
  const date = state.calendarDate;
  const monthLabel = date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const upcoming = [...state.events].sort((a, b) => a.start_time.localeCompare(b.start_time));
  let calendarContent = '';
  if (state.calendarMode === 'month') {
    const first = new Date(date.getFullYear(), date.getMonth(), 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const days = Array.from({ length: 42 }, (_, i) => {
      const day = new Date(start); day.setDate(start.getDate() + i);
      const dayEvents = upcoming.filter(event => event.start_time.slice(0, 10) === localDate(day)).slice(0, 3);
      return `<div class="calendar-day ${day.getMonth() !== date.getMonth() ? 'other-month' : ''} ${localDate(day) === localDate() ? 'today' : ''}" data-calendar-day="${localDate(day)}">
        <span class="day-number">${day.getDate()}</span>${dayEvents.map(event => `<div class="calendar-event" data-event-edit="${event.id}" title="${escapeHtml(event.title)}">${escapeHtml(formatTime(event.start_time))} ${escapeHtml(event.title)}</div>`).join('')}
        ${upcoming.filter(event => event.start_time.slice(0, 10) === localDate(day)).length > 3 ? '<div class="calendar-event">More events…</div>' : ''}
      </div>`;
    }).join('');
    calendarContent = `<div class="calendar-grid">${weekdays.map(day => `<div class="calendar-weekday">${day}</div>`).join('')}${days}</div>`;
  } else {
    let start;
    let end;
    if (state.calendarMode === 'day') {
      start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      end = new Date(start); end.setDate(start.getDate() + 1);
    } else {
      start = new Date(date); start.setDate(date.getDate() - date.getDay()); start.setHours(0, 0, 0, 0);
      end = new Date(start); end.setDate(start.getDate() + 7);
    }
    const periodEvents = upcoming.filter(event => {
      const eventDate = new Date(event.start_time);
      return eventDate >= start && eventDate < end;
    });
    calendarContent = periodEvents.length ? `<div class="calendar-list">${periodEvents.map(event => calendarListItem(event)).join('')}</div>` : '<div class="empty-state"><span>▦</span>No events in this time range.</div>';
  }
  $('#view-calendar').innerHTML = `
    <div class="page-heading"><div><span class="eyebrow">MAKE TIME FOR WHAT MATTERS</span><h1>Calendar</h1><p>Your plans, thoughtfully laid out.</p></div><div class="heading-actions"><button class="button button-primary" id="new-event">+ New event</button></div></div>
    <div class="content-card calendar-card"><div class="calendar-toolbar"><div class="calendar-nav"><button class="icon-button" id="calendar-prev" aria-label="Previous">‹</button><button class="calendar-month" id="calendar-today">${escapeHtml(monthLabel)}</button><button class="icon-button" id="calendar-next" aria-label="Next">›</button></div>
      <div class="calendar-controls">${['day', 'week', 'month'].map(mode => `<button class="calendar-control ${state.calendarMode === mode ? 'active' : ''}" data-calendar-mode="${mode}">${titleCase(mode)}</button>`).join('')}</div>
    </div>${calendarContent}</div>
    <h3 class="today-events-heading">Upcoming events</h3>
    <div class="calendar-list">${upcoming.filter(event => new Date(event.end_time) >= new Date()).slice(0, 6).map(event => calendarListItem(event)).join('') || '<div class="empty-state">Your upcoming events will appear here.</div>'}</div>
    <div id="event-form-slot"></div>`;
  $('#calendar-prev').addEventListener('click', () => moveCalendar(-1));
  $('#calendar-next').addEventListener('click', () => moveCalendar(1));
  $('#calendar-today').addEventListener('click', () => { state.calendarDate = new Date(); renderCalendar(); });
  $$('[data-calendar-mode]').forEach(button => button.addEventListener('click', () => { state.calendarMode = button.dataset.calendarMode; renderCalendar(); }));
  $('#new-event').addEventListener('click', () => showEventForm());
  $$('[data-calendar-day]').forEach(day => day.addEventListener('dblclick', () => showEventForm(null, day.dataset.calendarDay)));
  $$('[data-event-edit]').forEach(button => button.addEventListener('click', event => {
    event.stopPropagation();
    showEventForm(state.events.find(item => item.id === Number(button.dataset.eventEdit)));
  }));
  $$('[data-event-delete]').forEach(button => button.addEventListener('click', () => deleteItem('event', Number(button.dataset.eventDelete))));
}

function calendarListItem(event) {
  const start = new Date(event.start_time);
  return `<div class="calendar-list-item"><div class="calendar-list-date">${escapeHtml(formatDate(event.start_time, { weekday: 'short', month: 'short', day: 'numeric' }))}</div>
    <div><div class="calendar-list-title">${escapeHtml(event.title)}</div><div class="calendar-list-time">${escapeHtml(formatTime(event.start_time))} – ${escapeHtml(formatTime(event.end_time))}${event.description ? ` · ${escapeHtml(event.description)}` : ''}</div></div>
    <div class="calendar-event-actions"><button class="mini-button" data-event-edit="${event.id}" title="Edit event">✎</button><button class="mini-button" data-event-delete="${event.id}" title="Delete event">×</button></div></div>`;
}

function moveCalendar(amount) {
  if (state.calendarMode === 'month') state.calendarDate.setMonth(state.calendarDate.getMonth() + amount);
  else state.calendarDate.setDate(state.calendarDate.getDate() + amount * (state.calendarMode === 'week' ? 7 : 1));
  renderCalendar();
}

function showEventForm(event = null, selectedDate = null) {
  const slot = $('#event-form-slot');
  const selected = event ? new Date(event.start_time) : selectedDate ? new Date(`${selectedDate}T10:00`) : new Date(Date.now() + 60 * 60 * 1000);
  const end = event ? new Date(event.end_time) : new Date(selected.getTime() + 60 * 60 * 1000);
  const toInput = value => {
    const local = new Date(value.getTime() - value.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  };
  slot.innerHTML = `<form id="event-form" class="content-card inline-form">
    <div class="inline-form-head"><h3>${event ? 'Edit event proposal' : 'Create an event proposal'}</h3><button class="mini-button" type="button" data-close-form="event-form">×</button></div>
    <input type="hidden" name="entity_id" value="${event ? event.id : ''}">
    <div class="form-grid"><label class="form-field span-two">Event title<input name="title" maxlength="160" required value="${escapeHtml(event?.title || '')}" placeholder="What are you planning?"></label>
      <label class="form-field span-two">Description<textarea name="description" maxlength="3000" placeholder="A few helpful details">${escapeHtml(event?.description || '')}</textarea></label>
      <label class="form-field">Starts<input name="start_time" type="datetime-local" required value="${toInput(selected)}"></label>
      <label class="form-field">Ends<input name="end_time" type="datetime-local" required value="${toInput(end)}"></label>
      <label class="form-field">Reminder<select name="reminder_minutes">${[[0,'None'],[5,'5 minutes'],[10,'10 minutes'],[15,'15 minutes'],[30,'30 minutes'],[60,'1 hour'],[1440,'1 day']].map(([value,label]) => `<option value="${value}" ${Number(event?.reminder_minutes ?? 10) === value ? 'selected' : ''}>${label}</option>`).join('')}</select></label></div>
    <div class="form-actions"><button type="button" class="button button-quiet" data-close-form="event-form">Cancel</button><button class="button button-primary" type="submit">Review proposal →</button></div></form>`;
  $('#event-form').addEventListener('submit', submitEventForm);
  $$('[data-close-form="event-form"]').forEach(button => button.addEventListener('click', () => { slot.innerHTML = ''; }));
  slot.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function submitEventForm(event) {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(event.currentTarget).entries());
  const entityId = values.entity_id;
  delete values.entity_id;
  values.reminder_minutes = Number(values.reminder_minutes);
  try {
    const result = await api('/api/actions', {
      method: 'POST', body: JSON.stringify({ action_type: entityId ? 'update' : 'create', entity_type: 'event', entity_id: entityId || null, proposed: values }),
    });
    $('#event-form-slot').innerHTML = '';
    openConfirmation(result.action);
  } catch (error) { toast(error.message, true); }
}

function actionSummary(action) {
  const item = action.proposed || {};
  const entity = action.entity_type === 'event' ? 'event' : 'task';
  const actionName = action.action_type === 'create' ? 'Create' : action.action_type === 'update' ? 'Update' : 'Delete';
  const detailRows = entity === 'event'
    ? [['Date', formatDate(item.start_time, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })],
      ['Time', `${formatTime(item.start_time)} – ${formatTime(item.end_time)}`],
      ['Reminder', item.reminder_minutes ? `${item.reminder_minutes} minutes before` : 'None']]
    : [['Priority', item.priority || 'Medium'], ['Due date', formatDate(item.due_date)], ['Category', item.category || 'Personal']];
  if (item.description) detailRows.push(['Details', item.description]);
  return { actionName, entity, item, detailRows };
}

function openConfirmation(action) {
  state.activeProposal = action;
  const { actionName, entity, item, detailRows } = actionSummary(action);
  const destructive = action.action_type === 'delete';
  $('#modal-symbol').textContent = destructive ? '!' : action.action_type === 'update' ? '✎' : '✦';
  $('#modal-title').textContent = `${actionName} ${entity}`;
  $('#modal-subtitle').textContent = destructive
    ? 'This item will be permanently removed after you confirm.'
    : 'Review the details. Nothing will change until you confirm.';
  const conflicts = (item.conflicts || []).map(conflict =>
    `${conflict.title} (${formatTime(conflict.start_time)}–${formatTime(conflict.end_time)})`
  );
  $('#modal-details').innerHTML = `<h4>${escapeHtml(item.title || 'Untitled')}</h4>${detailRows.map(([label, value]) => `<div class="proposal-line"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value || '—')}</strong></div>`).join('')}${conflicts.length ? `<div class="conflict-notice"><b>Schedule conflict${conflicts.length > 1 ? 's' : ''}</b><span>${conflicts.map(escapeHtml).join('<br>')}</span></div>` : ''}`;
  $('#modal-confirm').innerHTML = `${destructive ? 'Confirm delete' : 'Confirm change'} <span>→</span>`;
  $('#modal-confirm').classList.toggle('button-danger', destructive);
  $('#modal-backdrop').classList.remove('hidden');
}

function closeConfirmation() {
  $('#modal-backdrop').classList.add('hidden');
  state.activeProposal = null;
}

async function cancelProposal(action, closeModal = false) {
  try {
    await api(`/api/actions/${encodeURIComponent(action.id)}/cancel`, { method: 'POST', body: '{}' });
    if (closeModal) closeConfirmation();
    settleChatAction(action.id, 'Proposal cancelled — nothing was changed.');
    await loadData();
    toast('Proposal discarded. No changes were made.');
  } catch (error) { toast(error.message, true); }
}

$('#modal-close').addEventListener('click', () => {
  if (state.activeProposal) cancelProposal(state.activeProposal, true);
});
$('#modal-cancel').addEventListener('click', () => {
  if (state.activeProposal) cancelProposal(state.activeProposal, true);
});
$('#modal-confirm').addEventListener('click', async () => {
  if (!state.activeProposal) return;
  const action = state.activeProposal;
  $('#modal-confirm').disabled = true;
  try {
    const result = await api(`/api/actions/${encodeURIComponent(action.id)}/confirm`, { method: 'POST', body: '{}' });
    closeConfirmation();
    settleChatAction(action.id, result.warning || 'Change confirmed — saved successfully.');
    await loadData();
    toast(result.warning || result.message, Boolean(result.warning));
  } catch (error) { toast(error.message, true); }
  finally { $('#modal-confirm').disabled = false; }
});

function chatHistoryKey() { return `taskpilot-chat-${state.user.id}`; }
function getChatHistory() {
  try {
    const history = JSON.parse(localStorage.getItem(chatHistoryKey()) || '[]');
    return Array.isArray(history) ? history.slice(-40) : [];
  } catch { return []; }
}
function saveChatHistory(history) { localStorage.setItem(chatHistoryKey(), JSON.stringify(history.slice(-40))); }
function settleChatAction(actionId, message) {
  const history = getChatHistory();
  let changed = false;
  for (const item of history) {
    if (item.action?.id === actionId) {
      item.action = null;
      item.text = `${item.text}\n\n${message}`;
      changed = true;
    }
  }
  if (changed) saveChatHistory(history);
}

function renderAssistant() {
  const history = getChatHistory();
  $('#view-assistant').innerHTML = `
    <div class="page-heading"><div><span class="eyebrow">YOUR THOUGHTFUL PLANNING PARTNER</span><h1>AI assistant</h1><p>Share what’s on your mind. You’re always in control.</p></div></div>
    <div class="assistant-layout">
      <section class="content-card chat-card">
        <header class="chat-header"><span class="assistant-avatar">✳</span><span><b>TaskPilot AI assistant</b><small>Ready when you are</small></span></header>
        <div class="chat-messages" id="chat-messages">
          ${history.length ? history.map(renderChatItem).join('') : `<div class="chat-message assistant">Hi ${escapeHtml(state.user.name.split(' ')[0])}! I can help you make a plan, organise your tasks, or find some focus time. What would you like to work on?</div>`}
        </div>
        <div class="chat-suggestions"><button class="suggestion-chip">Show my pending tasks</button><button class="suggestion-chip">Plan my day</button><button class="suggestion-chip">Organise by priority</button><button class="suggestion-chip">Find free time this week</button></div>
        <form class="chat-compose" id="chat-form"><input id="chat-input" autocomplete="off" placeholder="Tell me what’s on your mind..." maxlength="2000" required><button class="button button-primary chat-send" id="chat-send" aria-label="Send message">↑</button></form>
      </section>
      <aside class="assistant-aside">
        <section class="panel-card"><div class="panel-title"><div><h3>Try asking</h3><p>A few ideas to get started</p></div></div>
          <div class="prompt-item">“I want to study Python tomorrow at 10 AM.”</div>
          <div class="prompt-item">“Remind me to finish my assignment.”</div>
          <div class="prompt-item">“Show my pending tasks.”</div>
          <div class="prompt-item">“Organise my tasks by priority.”</div>
        </section>
        <section class="panel-card"><div class="panel-title"><div><h3>You’re in control</h3></div></div>
          <p class="muted" style="font-size:10px;line-height:1.7;margin:0">I’ll prepare a proposal, but I never create, edit, or delete anything without your explicit confirmation.</p>
        </section>
      </aside>
    </div>`;
  const messages = $('#chat-messages');
  messages.scrollTop = messages.scrollHeight;
  $('#chat-form').addEventListener('submit', sendChatMessage);
  $$('.suggestion-chip').forEach(button => button.addEventListener('click', () => {
    $('#chat-input').value = button.textContent.replace(/[“”]/g, '');
    $('#chat-form').requestSubmit();
  }));
  $$('.chat-proposal [data-action-confirm]').forEach(button => button.addEventListener('click', () => {
    const action = getChatHistory().find(item => item.action?.id === button.dataset.actionConfirm)?.action;
    if (action) openConfirmation(action);
  }));
  $$('.chat-proposal [data-action-cancel]').forEach(button => button.addEventListener('click', async () => {
    const action = getChatHistory().find(item => item.action?.id === button.dataset.actionCancel)?.action;
    if (action) await cancelProposal(action);
  }));
}

function renderChatItem(item) {
  const role = item.role === 'user' ? 'user' : 'assistant';
  const text = `<div class="chat-message ${role}">${escapeHtml(item.text)}</div>`;
  if (!item.action) return text;
  const { actionName, entity, item: data, detailRows } = actionSummary(item.action);
  const conflicts = (data.conflicts || []).map(conflict =>
    `${conflict.title} (${formatTime(conflict.start_time)}–${formatTime(conflict.end_time)})`
  );
  return `${text}<div class="chat-proposal"><div class="proposal-card">
    <div class="proposal-card-head">✦ &nbsp; PROPOSED ${escapeHtml(entity.toUpperCase())} · ${escapeHtml(actionName.toUpperCase())}</div>
    <h4>${escapeHtml(data.title || 'Untitled')}</h4>
    ${detailRows.map(([label, value]) => `<div class="proposal-line"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value || '—')}</strong></div>`).join('')}
    ${conflicts.length ? `<div class="conflict-notice"><b>Schedule conflict${conflicts.length > 1 ? 's' : ''}</b><span>${conflicts.map(escapeHtml).join('<br>')}</span></div>` : ''}
    <div class="proposal-buttons"><button class="button button-quiet" data-action-cancel="${escapeHtml(item.action.id)}">Cancel</button><button class="button button-primary" data-action-confirm="${escapeHtml(item.action.id)}">Review & confirm</button></div>
  </div></div>`;
}

async function sendChatMessage(event) {
  event.preventDefault();
  const input = $('#chat-input');
  const message = input.value.trim();
  if (!message) return;
  const history = getChatHistory();
  history.push({ role: 'user', text: message });
  saveChatHistory(history);
  input.value = '';
  renderAssistant();
  const send = $('#chat-send');
  send.disabled = true;
  try {
    const result = await api('/api/assistant', { method: 'POST', body: JSON.stringify({ message }) });
    const latest = getChatHistory();
    latest.push({ role: 'assistant', text: result.reply, action: result.action });
    saveChatHistory(latest);
    renderAssistant();
  } catch (error) {
    const latest = getChatHistory();
    latest.push({ role: 'assistant', text: error.message });
    saveChatHistory(latest);
    renderAssistant();
    toast(error.message, true);
  }
}

function renderSettings() {
  $('#view-settings').innerHTML = `
    <div class="page-heading"><div><span class="eyebrow">MAKE DAYLIGHT YOURS</span><h1>Settings</h1><p>Manage your workspace and connected services.</p></div></div>
    <div class="settings-grid">
      <section class="content-card settings-card"><h3>Your profile</h3><p>Your account details for this personal workspace.</p>
        <label class="form-field">Name<input value="${escapeHtml(state.user.name)}" readonly></label>
        <label class="form-field">Email address<input value="${escapeHtml(state.user.email)}" readonly></label>
        <div class="security-note">Your account is protected with a securely hashed password.</div>
      </section>
      <section class="content-card settings-card"><h3>Google Calendar</h3><p>Sync calendar events only after you confirm each proposal.</p>
        <div class="integration-status"><span class="status-dot ${state.googleConnected ? 'connected' : ''}"></span>${state.googleConnected ? 'Google Calendar is connected' : state.googleConfigured ? 'Not connected' : 'OAuth credentials are not configured'}</div>
        <div class="settings-actions">${state.googleConnected
          ? '<button class="button button-quiet" id="google-disconnect">Disconnect Google Calendar</button>'
          : `<button class="button button-primary" id="google-connect" ${state.googleConfigured ? '' : 'disabled'}>Connect Google Calendar →</button>`}</div>
      </section>
      <section class="content-card settings-card"><h3>Appearance</h3><p>Choose the look that feels right for your day.</p><div class="settings-actions"><button class="button button-quiet" id="settings-theme">${state.theme === 'dark' ? '☀ Switch to light mode' : '☾ Switch to dark mode'}</button></div></section>
      <section class="content-card settings-card"><h3>Session</h3><p>Sign out of this personal workspace on this device.</p><div class="settings-actions"><button class="button button-quiet" id="sign-out">Sign out</button></div></section>
    </div>`;
  $('#settings-theme').addEventListener('click', toggleTheme);
  $('#sign-out').addEventListener('click', signOut);
  $('#google-connect')?.addEventListener('click', () => { window.location.href = '/api/calendar/google/connect'; });
  $('#google-disconnect')?.addEventListener('click', disconnectGoogle);
}

async function disconnectGoogle() {
  try {
    await api('/api/calendar/google/disconnect', { method: 'POST', body: '{}' });
    await loadGoogleStatus();
    renderSettings();
    toast('Google Calendar disconnected.');
  } catch (error) { toast(error.message, true); }
}

function toggleTheme() {
  state.theme = state.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('taskpilot-theme', state.theme);
  document.body.classList.toggle('dark', state.theme === 'dark');
  renderSettings();
}
$('#theme-toggle').addEventListener('click', toggleTheme);
$('#mobile-menu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
$('#profile-button').addEventListener('click', signOut);
$('#top-avatar').addEventListener('click', () => showView('settings'));

async function signOut() {
  try {
    await api('/api/auth/logout', { method: 'POST', body: '{}' });
    state.user = null;
    $('#application').classList.add('hidden');
    $('#auth-screen').classList.remove('hidden');
    showAuth('login');
    toast('You’ve been signed out.');
  } catch (error) { toast(error.message, true); }
}

$('#modal-backdrop').addEventListener('click', event => {
  if (event.target === $('#modal-backdrop')) {
    if (state.activeProposal) cancelProposal(state.activeProposal, true);
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#modal-backdrop').classList.contains('hidden')) {
    if (state.activeProposal) cancelProposal(state.activeProposal, true);
  }
});

(async function initialize() {
  showAuth('login');
  if (new URLSearchParams(location.search).has('connected')) toast('Google Calendar connected successfully.');
  if (new URLSearchParams(location.search).has('integration_error')) toast('Google Calendar could not be connected.', true);
  try { await loadData(); } catch { /* The visitor is not signed in yet. */ }
})();
