(() => {
  const STORE = 'taskpilot-pages-demo-v1';
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
  const localDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const parseDate = value => new Date(`${String(value || '').slice(0, 10)}T12:00:00`);
  const fmtDate = value => value ? parseDate(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No due date';
  const fmtTime = value => value ? new Date(value).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  const state = { ...readStore(), view: 'dashboard', calendarDate: new Date(), calendarMode: 'month', pending: null };

  function readStore() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) || '{}');
      return {
        tasks: Array.isArray(saved.tasks) ? saved.tasks : [
          { id: crypto.randomUUID(), title: 'Review product roadmap', description: 'Align the next milestones.', priority: 'High', category: 'Work', due_date: localDate(new Date(Date.now() + 86400000)), status: 'pending' },
          { id: crypto.randomUUID(), title: 'Read 20 pages', description: 'A few quiet minutes before bed.', priority: 'Low', category: 'Personal', due_date: null, status: 'pending' },
          { id: crypto.randomUUID(), title: 'Send design feedback', description: 'Share notes on the new dashboard.', priority: 'Medium', category: 'Work', due_date: null, status: 'completed' },
        ],
        events: Array.isArray(saved.events) ? saved.events : [],
        chats: Array.isArray(saved.chats) ? saved.chats : [],
        dark: Boolean(saved.dark),
        notice: saved.notice !== false,
      };
    } catch { return { tasks: [], events: [], chats: [], dark: false, notice: true }; }
  }
  function persist() {
    localStorage.setItem(STORE, JSON.stringify({
      tasks: state.tasks, events: state.events, chats: state.chats,
      dark: state.dark, notice: state.notice,
    }));
  }
  function notify(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => toast.classList.remove('show'), 3000);
  }
  function showView(name) {
    state.view = name;
    $$('.view-panel').forEach(panel => panel.classList.toggle('active', panel.id === `view-${name}`));
    $$('.nav-link[data-view]').forEach(link => link.classList.toggle('active', link.dataset.view === name));
    $('#page-title').textContent = ({ dashboard: 'Overview', tasks: 'My tasks', calendar: 'Calendar', assistant: 'AI assistant', completed: 'Completed', settings: 'About this demo' })[name];
    $('#sidebar').classList.remove('open');
    renderView(name);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function refresh() {
    document.body.classList.toggle('dark', state.dark);
    $('#demo-banner').classList.toggle('hidden', !state.notice);
    $('#nav-count').textContent = state.tasks.filter(task => task.status === 'pending').length;
    renderView(state.view);
  }
  function renderView(name) {
    ({ dashboard: renderDashboard, tasks: renderTasks, calendar: renderCalendar, assistant: renderAssistant, completed: renderCompleted, settings: renderSettings })[name]?.();
  }
  const taskItem = task => `<div class="task-row ${task.status === 'completed' ? 'done' : ''}">
    <button class="check-button ${task.status === 'completed' ? 'checked' : ''}" data-toggle-task="${esc(task.id)}" aria-label="Toggle completion">${task.status === 'completed' ? '✓' : ''}</button>
    <div class="task-main"><div class="task-name">${esc(task.title)}</div><div class="task-meta"><span class="priority ${esc(task.priority.toLowerCase())}">${esc(task.priority)}</span><span>${esc(task.due_date ? fmtDate(task.due_date) : task.category)}</span></div></div></div>`;
  function renderDashboard() {
    const total = state.tasks.length, completed = state.tasks.filter(task => task.status === 'completed').length;
    const pending = state.tasks.filter(task => task.status === 'pending');
    const overdue = pending.filter(task => task.due_date && task.due_date < localDate(new Date())).length;
    const percent = total ? Math.round(completed / total * 100) : 0;
    const todayEvents = state.events.filter(event => event.start_time.slice(0, 10) === localDate(new Date()));
    $('#view-dashboard').innerHTML = `<div class="welcome-banner"><div><span class="eyebrow">YOUR PERSONAL ASSISTANT FOR SMARTER PLANNING</span><h1>Make room for what matters. ✦</h1><p>Your tasks and plans, gathered in one calm place.</p><button class="button" data-new-task>+ Add a task →</button></div><div class="banner-art"><div class="banner-orbit"></div><div class="banner-check">✓</div></div></div>
      <div class="stats-grid">${[['☷', total, 'Total tasks', ''], ['✓', completed, 'Completed', 'green'], ['◷', pending.length, 'Pending', 'orange'], ['!', overdue, 'Overdue', 'red']].map(([icon, value, label, tint]) => `<article class="stat-card"><span class="stat-icon ${tint}">${icon}</span><div><div class="stat-value">${value}</div><div class="stat-label">${label}</div></div></article>`).join('')}</div>
      <div class="dashboard-grid"><section class="card"><div class="panel-title"><div><h3>Your next steps</h3><p>A little progress, one task at a time</p></div><button class="small-link" data-view="tasks">View all →</button></div><div class="task-list">${pending.length ? pending.slice(0, 5).map(taskItem).join('') : '<div class="empty-state"><span>✦</span>You’re all caught up.</div>'}</div></section>
      <section class="card"><div class="panel-title"><div><h3>Your progress</h3><p>Every completed task counts</p></div></div><div class="progress-ring" style="--progress:${percent}%"><div class="progress-copy"><strong>${percent}%</strong><small>completed</small></div></div><div class="progress-caption">${completed} of ${total} tasks completed</div><div class="panel-title" style="margin-top:22px"><h3>Today’s schedule</h3><button class="small-link" data-view="calendar">Calendar →</button></div>${todayEvents.length ? todayEvents.map(event => `<div class="event-item"><span class="event-date">${esc(fmtTime(event.start_time))}</span><div><div class="event-title">${esc(event.title)}</div><div class="event-time">${esc(fmtTime(event.start_time))}–${esc(fmtTime(event.end_time))}</div></div></div>`).join('') : '<div class="empty-state">Nothing scheduled today.</div>'}</section></div>`;
    bindCommon($('#view-dashboard'));
    $('[data-new-task]').addEventListener('click', () => { showView('tasks'); openTaskForm(); });
  }
  function renderTasks() {
    const list = state.tasks.filter(task => task.status === 'pending');
    $('#view-tasks').innerHTML = `<div class="page-heading"><div><span class="eyebrow">STAY ON TOP OF THINGS</span><h1>My tasks</h1><p>${list.length} things on your plate. You’ve got this.</p></div><div class="heading-actions"><button class="button button-primary" id="new-task">+ New task</button><button class="button button-quiet" data-view="assistant">✳ Ask assistant</button></div></div>
      <div class="card inline-form hidden" id="task-form-wrap"><h3 id="task-form-title">Create task proposal</h3><form id="task-form"><input type="hidden" name="id"><div class="form-grid"><label class="field span-two">Title<input name="title" maxlength="160" required placeholder="What needs to get done?"></label><label class="field span-two">Description<textarea name="description" maxlength="1000" placeholder="Add a few helpful details"></textarea></label><label class="field">Priority<select name="priority"><option>High</option><option selected>Medium</option><option>Low</option></select></label><label class="field">Category<input name="category" value="Personal" maxlength="60"></label><label class="field">Due date<input name="due_date" type="date"></label></div><div class="form-actions"><button class="button button-quiet" type="button" id="close-task-form">Cancel</button><button class="button button-primary" type="submit">Review proposal →</button></div></form></div>
      <div class="toolbar"><input class="search-input" id="task-search" placeholder="⌕  Search tasks..."><select class="filter-select" id="priority-filter"><option value="">All priorities</option><option>High</option><option>Medium</option><option>Low</option></select></div><div class="card task-table" id="task-table"></div>`;
    $('#new-task').addEventListener('click', openTaskForm);
    $('#close-task-form').addEventListener('click', () => $('#task-form-wrap').classList.add('hidden'));
    $('#task-form').addEventListener('submit', event => {
      event.preventDefault();
      const value = Object.fromEntries(new FormData(event.currentTarget).entries());
      const id = value.id; delete value.id;
      value.due_date = value.due_date || null;
      value.status = id ? (state.tasks.find(task => task.id === id)?.status || 'pending') : 'pending';
      propose({ type: id ? 'update' : 'create', entity: 'task', id, item: { ...value, id: id || crypto.randomUUID() } });
    });
    $('#task-search').addEventListener('input', drawTaskTable);
    $('#priority-filter').addEventListener('change', drawTaskTable);
    drawTaskTable(); bindCommon($('#view-tasks'));
  }
  function openTaskForm(task) {
    const form = $('#task-form');
    if (!form) return;
    $('#task-form-wrap').classList.remove('hidden');
    $('#task-form-title').textContent = task ? 'Edit task proposal' : 'Create task proposal';
    form.reset(); form.elements.id.value = task?.id || '';
    form.elements.title.value = task?.title || '';
    form.elements.description.value = task?.description || '';
    form.elements.priority.value = task?.priority || 'Medium';
    form.elements.category.value = task?.category || 'Personal';
    form.elements.due_date.value = task?.due_date || '';
    $('#task-form-wrap').scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function drawTaskTable() {
    const table = $('#task-table'); if (!table) return;
    const search = ($('#task-search').value || '').toLowerCase();
    const priority = $('#priority-filter').value;
    const tasks = state.tasks.filter(task => task.status === 'pending' && (!search || `${task.title} ${task.description}`.toLowerCase().includes(search)) && (!priority || task.priority === priority));
    table.innerHTML = tasks.length ? `<div class="table-head"><span>Task</span><span>Category</span><span>Priority</span><span>Due date</span><span></span></div>${tasks.map(task => `<div class="table-row"><div><div class="table-title">${esc(task.title)}</div><div class="table-description">${esc(task.description || 'No description')}</div></div><span class="category-chip">${esc(task.category)}</span><span class="priority ${esc(task.priority.toLowerCase())}">${esc(task.priority)}</span><span class="muted">${esc(fmtDate(task.due_date))}</span><div class="row-actions"><button class="mini-button" data-toggle-task="${esc(task.id)}" title="Complete">✓</button><button class="mini-button" data-edit-task="${esc(task.id)}" title="Edit">✎</button><button class="mini-button" data-delete-task="${esc(task.id)}" title="Delete">×</button></div></div>`).join('')}` : '<div class="empty-state"><span>✦</span>No matching tasks. Add one when you’re ready.</div>';
    bindTaskActions(table);
  }
  function renderCompleted() {
    const tasks = state.tasks.filter(task => task.status === 'completed');
    $('#view-completed').innerHTML = `<div class="page-heading"><div><span class="eyebrow">LOOK HOW FAR YOU’VE COME</span><h1>Completed tasks</h1><p>${tasks.length} wins, big and small.</p></div></div><div class="card task-table">${tasks.length ? tasks.map(task => `<div class="table-row"><div><div class="table-title">${esc(task.title)}</div><div class="table-description">${esc(task.description || 'Completed task')}</div></div><span class="status-pill done">Completed</span><span class="priority ${esc(task.priority.toLowerCase())}">${esc(task.priority)}</span><span class="muted">${esc(fmtDate(task.due_date))}</span><div class="row-actions"><button class="mini-button" data-toggle-task="${esc(task.id)}" title="Reopen">↶</button><button class="mini-button" data-delete-task="${esc(task.id)}" title="Delete">×</button></div></div>`).join('') : '<div class="empty-state"><span>✓</span>Your finished tasks will appear here.</div>'}</div>`;
    bindTaskActions($('#view-completed'));
  }
  function toInputDate(value) {
    const date = value ? new Date(value) : new Date(Date.now() + 3600000);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  }
  function renderCalendar() {
    const month = state.calendarDate;
    const events = [...state.events].sort((a, b) => a.start_time.localeCompare(b.start_time));
    let calendarBody;
    if (state.calendarMode === 'month') {
      const first = new Date(month.getFullYear(), month.getMonth(), 1);
      const start = new Date(first); start.setDate(first.getDate() - first.getDay());
      const days = Array.from({ length: 42 }, (_, index) => {
        const day = new Date(start); day.setDate(start.getDate() + index);
        const dateString = localDate(day);
        const dayEvents = events.filter(event => event.start_time.slice(0, 10) === dateString);
        return `<div class="calendar-day ${day.getMonth() === month.getMonth() ? '' : 'other'} ${dateString === localDate(new Date()) ? 'today' : ''}" data-date="${dateString}"><span class="day-number">${day.getDate()}</span>${dayEvents.slice(0, 2).map(event => `<div class="calendar-event" data-edit-event="${esc(event.id)}">${esc(fmtTime(event.start_time))} ${esc(event.title)}</div>`).join('')}</div>`;
      }).join('');
      calendarBody = `<div class="calendar-grid">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(day => `<div class="calendar-weekday">${day}</div>`).join('')}${days}</div>`;
    } else {
      const from = new Date(month); from.setHours(0, 0, 0, 0);
      if (state.calendarMode === 'week') from.setDate(from.getDate() - from.getDay());
      const to = new Date(from); to.setDate(to.getDate() + (state.calendarMode === 'week' ? 7 : 1));
      const visible = events.filter(event => new Date(event.start_time) >= from && new Date(event.start_time) < to);
      calendarBody = visible.length ? `<div class="event-list">${visible.map(eventRow).join('')}</div>` : '<div class="empty-state">No events in this time range.</div>';
    }
    $('#view-calendar').innerHTML = `<div class="page-heading"><div><span class="eyebrow">MAKE TIME FOR WHAT MATTERS</span><h1>Calendar</h1><p>Your plans, thoughtfully laid out.</p></div><button class="button button-primary" id="new-event">+ New event</button></div>
      <div class="card calendar-card"><div class="calendar-toolbar"><div class="calendar-nav"><button class="icon-button" id="cal-prev">‹</button><button class="calendar-month" id="cal-today">${month.toLocaleDateString(undefined,{month:'long',year:'numeric'})}</button><button class="icon-button" id="cal-next">›</button></div><div class="calendar-controls">${['day','week','month'].map(mode => `<button class="calendar-control ${mode === state.calendarMode ? 'active' : ''}" data-mode="${mode}">${mode[0].toUpperCase()+mode.slice(1)}</button>`).join('')}</div></div>${calendarBody}</div>
      <h3 style="margin:22px 0 11px;font:700 13px Manrope,sans-serif">Upcoming events</h3><div class="event-list">${events.filter(event => new Date(event.end_time) >= new Date()).slice(0,6).map(eventRow).join('') || '<div class="empty-state">Your events will appear here.</div>'}</div>
      <div id="event-form-slot"></div>`;
    $('#new-event').addEventListener('click', () => openEventForm());
    $('#cal-prev').addEventListener('click', () => moveCalendar(-1));
    $('#cal-next').addEventListener('click', () => moveCalendar(1));
    $('#cal-today').addEventListener('click', () => { state.calendarDate = new Date(); renderCalendar(); });
    $$('[data-mode]').forEach(button => button.addEventListener('click', () => { state.calendarMode = button.dataset.mode; renderCalendar(); }));
    $$('[data-date]').forEach(day => day.addEventListener('dblclick', () => openEventForm(null, day.dataset.date)));
    bindEventActions($('#view-calendar'));
  }
  function eventRow(event) {
    return `<div class="event-item"><span class="event-date">${esc(parseDate(event.start_time).toLocaleDateString(undefined,{month:'short',day:'numeric'}))}</span><div><div class="event-title">${esc(event.title)}</div><div class="event-time">${esc(fmtTime(event.start_time))}–${esc(fmtTime(event.end_time))}${event.description ? ` · ${esc(event.description)}` : ''}</div></div><div class="row-actions"><button class="mini-button" data-edit-event="${esc(event.id)}" title="Edit">✎</button><button class="mini-button" data-delete-event="${esc(event.id)}" title="Delete">×</button></div></div>`;
  }
  function moveCalendar(delta) {
    if (state.calendarMode === 'month') state.calendarDate.setMonth(state.calendarDate.getMonth() + delta);
    else state.calendarDate.setDate(state.calendarDate.getDate() + delta * (state.calendarMode === 'week' ? 7 : 1));
    renderCalendar();
  }
  function openEventForm(event, day) {
    const slot = $('#event-form-slot'); if (!slot) return;
    const start = event?.start_time || `${day || localDate(new Date())}T10:00`;
    const end = event?.end_time || `${day || localDate(new Date())}T11:00`;
    slot.innerHTML = `<form id="event-form" class="card inline-form"><h3>${event ? 'Edit event proposal' : 'Create event proposal'}</h3><input type="hidden" name="id" value="${esc(event?.id || '')}"><div class="form-grid"><label class="field span-two">Title<input name="title" required maxlength="160" value="${esc(event?.title || '')}" placeholder="What are you planning?"></label><label class="field span-two">Description<textarea name="description">${esc(event?.description || '')}</textarea></label><label class="field">Starts<input name="start_time" type="datetime-local" required value="${esc(toInputDate(start))}"></label><label class="field">Ends<input name="end_time" type="datetime-local" required value="${esc(toInputDate(end))}"></label></div><div class="form-actions"><button type="button" class="button button-quiet" id="close-event-form">Cancel</button><button class="button button-primary" type="submit">Review proposal →</button></div></form>`;
    $('#close-event-form').addEventListener('click', () => { slot.innerHTML = ''; });
    $('#event-form').addEventListener('submit', eventSubmit);
    slot.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
  function eventSubmit(event) {
    event.preventDefault();
    const value = Object.fromEntries(new FormData(event.currentTarget).entries());
    const id = value.id; delete value.id;
    const start = new Date(value.start_time), end = new Date(value.end_time);
    if (!(end > start)) { notify('End time must be after start time.'); return; }
    value.start_time = start.toISOString(); value.end_time = end.toISOString();
    const conflicts = state.events.filter(item => item.id !== id && new Date(item.start_time) < end && new Date(item.end_time) > start);
    propose({ type: id ? 'update' : 'create', entity: 'event', id, item: { ...value, id: id || crypto.randomUUID(), conflicts: conflicts.map(item => item.title) } });
  }
  function renderAssistant() {
    $('#view-assistant').innerHTML = `<div class="page-heading"><div><span class="eyebrow">YOUR PERSONAL ASSISTANT FOR SMARTER PLANNING</span><h1>AI assistant</h1><p>This Pages demo uses sample local rules; it is not connected to an AI service.</p></div></div><div class="assistant-layout"><section class="card chat-card"><header class="chat-header">✳ &nbsp; TaskPilot AI assistant · Demo mode</header><div class="chat-messages" id="chat-messages">${state.chats.length ? state.chats.map(chatItem).join('') : '<div class="chat-message assistant">Hi! I can list pending tasks, help sort by priority, or draft a task or event proposal. Anything I suggest still needs your confirmation.</div>'}</div><div class="chat-suggestions">${['Show pending tasks','Plan my day','Organise by priority','Find free time this week'].map(text => `<button class="suggestion">${text}</button>`).join('')}</div><form class="chat-compose" id="chat-form"><input id="chat-input" required maxlength="500" placeholder="Describe what you’d like to plan..."><button class="button button-primary" type="submit">Send →</button></form></section><aside class="card"><div class="panel-title"><div><h3>Demo limitations</h3><p>Browser-only experience</p></div></div><p class="muted" style="font-size:10px;line-height:1.7">This assistant uses simple local rules. Gemini, Google Calendar, accounts, and server sync need the Flask backend on a server.</p></aside></div>`;
    $('#chat-form').addEventListener('submit', chatSubmit);
    $$('.suggestion').forEach(button => button.addEventListener('click', () => { $('#chat-input').value = button.textContent; $('#chat-form').requestSubmit(); }));
    $$('.chat-proposal [data-chat-confirm]').forEach(button => button.addEventListener('click', () => propose(findChatAction(button.dataset.chatConfirm))));
    $$('.chat-proposal [data-chat-cancel]').forEach(button => button.addEventListener('click', () => cancelChatAction(button.dataset.chatCancel)));
    $('#chat-messages').scrollTop = $('#chat-messages').scrollHeight;
  }
  function chatItem(item) {
    let html = `<div class="chat-message ${item.role === 'user' ? 'user' : 'assistant'}">${esc(item.text)}</div>`;
    if (item.action) html += `<div class="proposal-card chat-proposal"><div class="proposal-card-head">✦ &nbsp; PROPOSED ${item.action.entity.toUpperCase()} · ${item.action.type.toUpperCase()}</div><h4>${esc(item.action.item.title)}</h4><div class="proposal-line"><span>${item.action.entity === 'task' ? 'Priority' : 'Date'}</span><strong>${esc(item.action.entity === 'task' ? item.action.item.priority : fmtDate(item.action.item.start_time))}</strong></div><div class="proposal-buttons"><button class="button button-quiet" data-chat-cancel="${esc(item.action.id)}">Cancel</button><button class="button button-primary" data-chat-confirm="${esc(item.action.id)}">Review & confirm</button></div></div>`;
    return html;
  }
  function findChatAction(id) { return state.chats.find(item => item.action?.id === id)?.action; }
  function chatSubmit(event) {
    event.preventDefault();
    const text = $('#chat-input').value.trim(); if (!text) return;
    state.chats.push({ role: 'user', text });
    const result = respond(text);
    const entry = { role: 'assistant', text: result.reply };
    if (result.action) entry.action = result.action;
    state.chats.push(entry); persist(); renderAssistant();
  }
  function respond(text) {
    const lowered = text.toLowerCase();
    const pending = state.tasks.filter(task => task.status === 'pending');
    if (lowered.includes('pending') || lowered.includes('show my task') || lowered.includes('list task')) {
      return { reply: pending.length ? `Here are your pending tasks:\n${pending.map(task => `• ${task.title} — ${task.priority}`).join('\n')}` : 'You’re all caught up — no pending tasks.' };
    }
    if (lowered.includes('priorit') || lowered.includes('organise')) {
      const sorted = [...pending].sort((a, b) => ['High','Medium','Low'].indexOf(a.priority) - ['High','Medium','Low'].indexOf(b.priority));
      return { reply: sorted.length ? `Ordered by priority:\n${sorted.map(task => `• ${task.title} — ${task.priority}`).join('\n')}` : 'There are no pending tasks to organise.' };
    }
    if (lowered.includes('plan my day') || lowered.includes('daily plan')) {
      return { reply: `A gentle plan for today:\n${pending.slice(0,3).map(task => `• ${task.title} — ${task.priority}`).join('\n') || '• Your task list is clear. Enjoy the space.'}` };
    }
    if (lowered.includes('free time') || lowered.includes('available')) {
      const busy = state.events;
      const open = [];
      for (let offset=0; offset<7 && open.length<3; offset++) {
        const d = new Date(); d.setDate(d.getDate()+offset);
        const slot = new Date(d.getFullYear(),d.getMonth(),d.getDate(),9);
        while (slot.getHours()<17 && open.length < 3) {
          const end = new Date(slot.getTime()+3600000);
          if (slot > new Date() && !busy.some(event => new Date(event.start_time)<end && new Date(event.end_time)>slot)) { open.push(new Date(slot)); break; }
          slot.setMinutes(slot.getMinutes()+30);
        }
      }
      return { reply: open.length ? `Possible one-hour openings:\n${open.map(date => `• ${date.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})} · ${date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}`).join('\n')}` : 'I could not find an open workday slot in the next week.' };
    }
    const timeMatch = lowered.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
    let title = text.replace(/\b(i want to|i need to|please|remind me to|schedule|add|create|plan|for|tomorrow|today|at\s+\d{1,2}(?::\d{2})?\s*(?:am|pm))\b/gi, ' ').replace(/\s+/g,' ').trim().replace(/[.!?]+$/,'');
    if (!title) return { reply: 'Tell me the task or event you’d like to plan.' };
    if (timeMatch) {
      const date = new Date(); if (lowered.includes('tomorrow')) date.setDate(date.getDate()+1);
      let hour = Number(timeMatch[1])%12 + (timeMatch[3] === 'pm' ? 12 : 0);
      date.setHours(hour, Number(timeMatch[2] || 0), 0, 0);
      const end = new Date(date.getTime()+3600000);
      return { reply: 'I drafted an event proposal. Nothing is scheduled until you confirm.', action: { id: crypto.randomUUID(), type:'create', entity:'event', item:{ id:crypto.randomUUID(), title, description:'', start_time:date.toISOString(), end_time:end.toISOString() } } };
    }
    const due = lowered.includes('tomorrow') ? localDate(new Date(Date.now()+86400000)) : null;
    const priority = ['high','medium','low'].find(item => lowered.includes(item)) || 'medium';
    return { reply: 'I prepared a task proposal. Review it before anything is saved.', action: { id:crypto.randomUUID(), type:'create', entity:'task', item:{id:crypto.randomUUID(),title,description:'',priority:priority[0].toUpperCase()+priority.slice(1),category:'Personal',due_date:due,status:'pending'} } };
  }
  function renderSettings() {
    $('#view-settings').innerHTML = `<div class="page-heading"><div><span class="eyebrow">ABOUT THIS VERSION</span><h1>GitHub Pages demo</h1><p>TaskPilot AI — Your Personal Assistant for Smarter Planning.</p></div></div><section class="card settings-card"><h3>What works here</h3><p>Tasks, events, dashboard stats, assistant sample replies, and confirmation cards run in your browser. Your changes are saved in this browser’s local storage.</p><h3>What needs the backend</h3><p>User accounts, shared data across devices, Flask API, SQLite persistence, real Gemini responses, Google Calendar sync, reminders, and server-side security are not available on GitHub Pages. Use the README to deploy the full Flask app on a server.</p><button class="button button-quiet" id="clear-demo">Reset local demo data</button></section>`;
    $('#clear-demo').addEventListener('click', () => {
      if (!confirm('Reset tasks, events, and chat saved in this browser?')) return;
      localStorage.removeItem(STORE); location.reload();
    });
  }
  function bindCommon(root) { bindNavigation(root); bindTaskActions(root); }
  function bindNavigation(root) { $$('[data-view]',root).forEach(button => button.addEventListener('click', event => { event.preventDefault(); showView(button.dataset.view); })); }
  function bindTaskActions(root) {
    $$('[data-toggle-task]',root).forEach(button => button.addEventListener('click', () => {
      const task = state.tasks.find(item => item.id === button.dataset.toggleTask); if (!task) return;
      propose({ type:'update', entity:'task', id:task.id, item:{...task,status:task.status === 'completed' ? 'pending' : 'completed'} });
    }));
    $$('[data-edit-task]',root).forEach(button => button.addEventListener('click', () => openTaskForm(state.tasks.find(item => item.id === button.dataset.editTask))));
    $$('[data-delete-task]',root).forEach(button => button.addEventListener('click', () => {
      const task = state.tasks.find(item => item.id === button.dataset.deleteTask); if (task) propose({type:'delete',entity:'task',id:task.id,item:task});
    }));
  }
  function bindEventActions(root) {
    $$('[data-edit-event]',root).forEach(button => button.addEventListener('click', () => openEventForm(state.events.find(item => item.id === button.dataset.editEvent))));
    $$('[data-delete-event]',root).forEach(button => button.addEventListener('click', () => {
      const item = state.events.find(event => event.id === button.dataset.deleteEvent); if (item) propose({type:'delete',entity:'event',id:item.id,item});
    }));
  }
  function propose(action) {
    state.pending = action;
    $('#modal-title').textContent = `${action.type[0].toUpperCase()+action.type.slice(1)} ${action.entity}`;
    $('#modal-subtitle').textContent = action.type === 'delete' ? 'This item will be removed only after you confirm.' : 'Review the details. Nothing will change until you confirm.';
    const item = action.item;
    const rows = action.entity === 'task'
      ? [['Priority',item.priority],['Due date',fmtDate(item.due_date)],['Category',item.category]]
      : [['Date',fmtDate(item.start_time)],['Time',`${fmtTime(item.start_time)} – ${fmtTime(item.end_time)}`]];
    $('#modal-details').innerHTML = `<h4>${esc(item.title)}</h4>${rows.map(([key,value])=>`<div class="proposal-line"><span>${esc(key)}</span><strong>${esc(value || '—')}</strong></div>`).join('')}${item.conflicts?.length ? `<div class="proposal-line"><strong>Schedule overlap: ${item.conflicts.map(esc).join(', ')}</strong></div>` : ''}`;
    $('#modal-confirm').textContent = action.type === 'delete' ? 'Confirm delete →' : 'Confirm change →';
    $('#modal-confirm').classList.toggle('button-danger',action.type === 'delete');
    $('#modal-backdrop').classList.remove('hidden');
  }
  function closeModal() { $('#modal-backdrop').classList.add('hidden'); state.pending = null; }
  function settleChat(action, message) {
    if (!action) return;
    const entry = state.chats.find(item => item.action?.id === action.id);
    if (entry) { entry.action = null; entry.text += `\n\n${message}`; }
  }
  function confirmProposal(action) {
    if (!action) return;
    if (action.type === 'delete') {
      const target = action.entity === 'task' ? state.tasks : state.events;
      const index = target.findIndex(item => item.id === action.id);
      if (index >= 0) target.splice(index,1);
    } else {
      const target = action.entity === 'task' ? state.tasks : state.events;
      const index = action.id ? target.findIndex(item => item.id === action.id) : -1;
      if (index < 0) target.push(action.item); else target[index] = action.item;
      if (action.entity === 'task' && action.item.status === 'pending') action.item.status = 'pending';
    }
    settleChat(action,'Confirmed and saved in this browser.');
    persist(); closeModal(); refresh(); notify('Confirmed. Saved in this browser.');
  }
  function cancelProposal() {
    if (!state.pending) return;
    settleChat(state.pending,'Proposal cancelled — nothing was changed.');
    persist(); closeModal(); refresh(); notify('Proposal discarded. No changes were made.');
  }
  function cancelChatAction(id) {
    const entry = state.chats.find(item => item.action?.id === id);
    if (!entry) return;
    entry.action = null; entry.text += '\n\nProposal cancelled — nothing was changed.';
    persist(); renderAssistant(); notify('Proposal discarded.');
  }
  $('#modal-confirm').addEventListener('click', () => confirmProposal(state.pending));
  $('#modal-cancel').addEventListener('click', cancelProposal);
  $('#modal-close').addEventListener('click', cancelProposal);
  $('#modal-backdrop').addEventListener('click', event => { if (event.target === $('#modal-backdrop')) cancelProposal(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && !$('#modal-backdrop').classList.contains('hidden')) cancelProposal(); });
  $('#theme-toggle').addEventListener('click', () => { state.dark = !state.dark; persist(); refresh(); });
  $('#mobile-menu').addEventListener('click', () => $('#sidebar').classList.toggle('open'));
  $('#dismiss-banner').addEventListener('click', () => { state.notice = false; persist(); refresh(); });
  $('#preview-login').addEventListener('submit', event => {
    event.preventDefault();
    event.currentTarget.reset();
    $('#auth-message').textContent = 'Sign-in is unavailable in this GitHub Pages demo. Your login details were not sent or saved; use the demo button instead.';
  });
  $('#enter-demo').addEventListener('click', () => {
    $('#auth-screen').classList.add('hidden');
    $('#demo-content').classList.remove('hidden');
    window.scrollTo({ top: 0 });
  });
  bindNavigation($('#sidebar'));
  refresh();
})();
