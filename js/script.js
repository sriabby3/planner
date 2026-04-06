(function () {
  'use strict';

  const form = document.querySelector('form');
  const taskListEl = document.getElementById('taskList');
  const textInput = document.getElementById('taskText');
  const timeInput = document.getElementById('taskTime');
  const prioritySelect = document.getElementById('taskPriority');
  const taskErrorEl = document.getElementById('taskError');

  const API = {
    get: '/get_tasks.exe',
    add: '/add_task.exe',
    del: '/delete_task.exe',
    update: '/update_task.exe',
  };

  const HISTORY_KEY = 'plannerHistory';

  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveHistory(history) {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  }

  async function fetchJson(url, options) {
    const res = await fetch(url, options);
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const msg = data?.error || 'Eroare server.';
      throw new Error(msg);
    }
    return data;
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (c) => {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      }[c];
    });
  }

  function upsertEmptyState(tasks) {
    if (tasks.length) return;
    taskListEl.innerHTML = '<p>Încă nu ai activități adăugate.</p>';
  }

  function createTaskElement(task, index, onDelete, onToggleDone) {
    const li = document.createElement('li');
    li.dataset.index = String(index);
    if (task.done) li.classList.add('is-done');

    const left = document.createElement('div');
    left.className = 'task-left';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'task-done';
    checkbox.id = `task-done-${index}`;
    checkbox.checked = !!task.done;
    checkbox.setAttribute('aria-label', `Marchează ca gata: ${task.text}`);
    checkbox.addEventListener('change', () => {
      onToggleDone(index, checkbox.checked, task);
    });

    const checkboxLabel = document.createElement('label');
    checkboxLabel.className = 'task-done-label';
    checkboxLabel.htmlFor = checkbox.id;
    checkboxLabel.textContent = 'Gata';

    const content = document.createElement('div');
    content.className = 'task-content';

    const title = document.createElement('span');
    title.className = 'task-title';
    title.innerHTML = `<strong>${escapeHtml(task.text)}</strong>`;

    const meta = document.createElement('span');
    meta.className = 'meta';

    const time = task.time ? escapeHtml(task.time) : '';
    const priority = task.priority ? escapeHtml(task.priority) : '';

    if (time && priority) {
      meta.textContent = `${time} · Prioritate: ${priority}`;
    } else if (time) {
      meta.textContent = time;
    } else if (priority) {
      meta.textContent = `Prioritate: ${priority}`;
    } else {
      meta.textContent = '';
    }

    content.appendChild(title);
    if (meta.textContent) content.appendChild(meta);

    left.appendChild(checkbox);
    left.appendChild(checkboxLabel);
    left.appendChild(content);

    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = 'Șterge';
    del.addEventListener('click', () => {
      onDelete(index);
    });

    li.appendChild(left);
    li.appendChild(del);

    return li;
  }

  function render(tasks) {

    if (!tasks.length) {
      upsertEmptyState(tasks);
      return;
    }

    const ul = document.createElement('ul');

    tasks.forEach((task, index) => {
      ul.appendChild(createTaskElement(task, index, deleteTaskByIndex, updateTaskDoneByIndex));
    });

    taskListEl.innerHTML = '';
    taskListEl.appendChild(ul);
  }

  async function loadAndRender() {
    const data = await fetchJson(API.get);
    if (data?.status !== 'ok') throw new Error(data?.error || 'Eroare server.');
    render(Array.isArray(data?.tasks) ? data.tasks : []);
  }

  async function addTaskFromForm() {
    const text = (textInput?.value ?? '').trim();
    if (!text) {
      if (taskErrorEl) taskErrorEl.textContent = 'Completează câmpul „Activitate”.';
      textInput?.focus();
      return;
    }

    const time = timeInput?.value ?? '';
    const priority = prioritySelect?.value ?? '';

    const data = await fetchJson(API.add, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, time, priority }),
    });

    if (data?.status !== 'ok') throw new Error(data?.error || 'Eroare server.');

    form.reset();
    if (taskErrorEl) taskErrorEl.textContent = '';
    render(Array.isArray(data?.tasks) ? data.tasks : []);
    textInput?.focus();
  }

  async function deleteTaskByIndex(index) {
    try {
      const data = await fetchJson(API.del, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ index }),
      });
      if (data?.status !== 'ok') throw new Error(data?.error || 'Eroare server.');
      render(Array.isArray(data?.tasks) ? data.tasks : []);
    } catch (err) {
      if (taskErrorEl) taskErrorEl.textContent = err?.message || 'Eroare.';
    }
  }

  async function updateTaskDoneByIndex(index, done, task) {
    try {
      const data = await fetchJson(API.update, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ index, done: !!done }),
      });
      if (data?.status !== 'ok') throw new Error(data?.error || 'Eroare server.');

      // Salvează în istoric când e bifat ca finalizat.
      if (done) {
        const history = loadHistory();
        const exists = history.some(
          (h) => h?.text === task?.text && (h?.time ?? '') === (task?.time ?? '') && (h?.priority ?? '') === (task?.priority ?? '')
        );
        if (!exists) {
          const item = {
            text: task?.text ?? '',
            time: task?.time ?? '',
            priority: task?.priority ?? '',
            completedAt: new Date().toISOString(),
          };
          saveHistory([item, ...history]);
        }
      }

      render(Array.isArray(data?.tasks) ? data.tasks : []);
    } catch (err) {
      if (taskErrorEl) taskErrorEl.textContent = err?.message || 'Eroare.';
    }
  }

  if (!form || !taskListEl || !textInput || !timeInput || !prioritySelect) {
    return;
  }

  textInput.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    addTaskFromForm().catch((err) => {
      if (taskErrorEl) taskErrorEl.textContent = err?.message || 'Eroare.';
    });
  });

  textInput.addEventListener('input', () => {
    if (!taskErrorEl) return;
    if (textInput.value.trim()) taskErrorEl.textContent = '';
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    addTaskFromForm().catch((err) => {
      if (taskErrorEl) taskErrorEl.textContent = err?.message || 'Eroare.';
    });
  });

  loadAndRender().catch((err) => {
    taskListEl.innerHTML = '<p>Nu pot încărca activitățile.</p>';
    if (taskErrorEl) taskErrorEl.textContent = err?.message || 'Eroare.';
  });
})();
