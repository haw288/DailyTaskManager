async function fetchTasks() {
  const res = await fetch('/tasks');
  return res.json();
}

function formatTime(iso) {
  return new Date(iso).toLocaleString();
}

let selectedWorkbook = null;
let selectedFileName = '';
let selectedFileHandle = null;

async function loadWorkbookFromFileHandle(handle) {
  const sheetSelect = document.getElementById('export-sheet');
  const status = document.getElementById('export-status');
  sheetSelect.innerHTML = '<option value="">Select sheet</option>';
  selectedWorkbook = null;
  selectedFileHandle = handle;
  selectedFileName = '';

  if (!handle) {
    document.getElementById('export-file-name').textContent = 'No file selected';
    return;
  }

  const file = await handle.getFile();
  selectedFileName = file.name;
  const buffer = await file.arrayBuffer();
  selectedWorkbook = XLSX.read(new Uint8Array(buffer), { type: 'array' });

  if (!selectedWorkbook.SheetNames || selectedWorkbook.SheetNames.length === 0) {
    selectedWorkbook = null;
    selectedFileHandle = null;
    status.textContent = 'No sheets found in file.';
    document.getElementById('export-file-name').textContent = selectedFileName;
    return;
  }

  selectedWorkbook.SheetNames.forEach(name => {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = name;
    sheetSelect.appendChild(option);
  });

  document.getElementById('export-file-name').textContent = selectedFileName;
  status.textContent = `Loaded ${selectedWorkbook.SheetNames.length} sheets from ${selectedFileName}`;
}

async function chooseExcelFile() {
  const status = document.getElementById('export-status');
  status.textContent = '';
  if (!window.showOpenFilePicker) {
    status.textContent = 'This browser does not support direct file writing.';
    return;
  }

  const [handle] = await window.showOpenFilePicker({
    types: [{
      description: 'Excel Workbook',
      accept: {
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['.xlsx'],
        'application/vnd.ms-excel': ['.xls'],
      },
    }],
    excludeAcceptAllOption: false,
    multiple: false,
  });

  if (!handle) {
    status.textContent = 'No file was selected.';
    return;
  }

  await loadWorkbookFromFileHandle(handle);
}

document.getElementById('choose-export-file').addEventListener('click', async () => {
  try {
    await chooseExcelFile();
  } catch (err) {
    const status = document.getElementById('export-status');
    status.textContent = 'Unable to open the Excel file.';
    console.error(err);
  }
});

function createTaskElement(task) {
  const row = document.createElement('tr');

  const taskCell = document.createElement('td');
  taskCell.innerHTML = `<strong>${task.title}</strong>`;

  const descCell = document.createElement('td');
  descCell.textContent = task.description || '-';

  const createdCell = document.createElement('td');
  createdCell.textContent = formatTime(task.created_at);

  const statusCell = document.createElement('td');
  const statusPill = document.createElement('span');
  statusPill.className = `status-pill ${task.completed ? 'done' : 'pending'}`;
  statusPill.textContent = task.completed ? 'Completed' : 'Pending';
  statusCell.appendChild(statusPill);

  const actionCell = document.createElement('td');
  actionCell.className = 'task-actions';

  const toggle = document.createElement('button');
  toggle.textContent = task.completed ? 'Undo' : 'Done';
  toggle.onclick = async () => {
    await fetch(`/tasks/${task.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...task, completed: !task.completed }),
    });
    load();
  };

  const del = document.createElement('button');
  del.textContent = 'Delete';
  del.onclick = async () => {
    const confirmed = window.confirm('Are you sure you want to delete this task?');
    if (!confirmed) {
      return;
    }
    await fetch(`/tasks/${task.id}`, { method: 'DELETE' });
    load();
  };

  actionCell.appendChild(toggle);
  actionCell.appendChild(del);

  row.appendChild(taskCell);
  row.appendChild(descCell);
  row.appendChild(createdCell);
  row.appendChild(statusCell);
  row.appendChild(actionCell);

  return row;
}

async function load() {
  const tasks = await fetchTasks();
  const list = document.getElementById('tasks');
  list.innerHTML = '';

  if (tasks.length === 0) {
    const emptyRow = document.createElement('tr');
    emptyRow.className = 'no-tasks';
    emptyRow.innerHTML = '<td colspan="5">No tasks found. Add a task or import one from Redmine.</td>';
    list.appendChild(emptyRow);
    return;
  }

  tasks.forEach(t => list.appendChild(createTaskElement(t)));
}

document.getElementById('file-settings-btn').addEventListener('click', () => {
  const dialog = document.getElementById('file-settings-dialog');
  dialog.showModal();
});

document.getElementById('close-dialog').addEventListener('click', () => {
  const dialog = document.getElementById('file-settings-dialog');
  dialog.close();
});

document.getElementById('save-file-settings').addEventListener('click', () => {
  const dialog = document.getElementById('file-settings-dialog');
  dialog.close();
  const status = document.getElementById('export-status');
  if (selectedFileName) {
    status.textContent = `Selected ${selectedFileName}`;
  }
});


document.getElementById('task-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = document.getElementById('title').value.trim();
  const description = document.getElementById('description').value.trim();
  if (!title) return;
  await fetch('/tasks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, description, completed: false }),
  });
  document.getElementById('title').value = '';
  document.getElementById('description').value = '';
  load();
});

load();

// Import from Redmine
document.getElementById('import-redmine').addEventListener('click', async () => {
  const status = document.getElementById('import-status');
  status.textContent = 'Importing...';
  try {
    const resp = await fetch('/redmine/import');
    if (!resp.ok) {
      const text = await resp.text();
      status.textContent = 'Failed: ' + resp.status;
      console.error('Redmine import failed', text);
      return;
    }
    const created = await resp.json();
    status.textContent = `Imported ${created.length} tasks`;
    load();
  } catch (err) {
    status.textContent = 'Error';
    console.error(err);
  }
});

function findFirstEmptyRow(sheet, startRow = 3) {
  const findCell = r => XLSX.utils.encode_cell({ c: 1, r: r - 1 });
  let row = startRow;
  while (true) {
    const cell = sheet[findCell(row)];
    if (!cell || cell.v === undefined || String(cell.v).trim() === '') {
      return row;
    }
    row += 1;
  }
}

function appendCompletedTasksToSheet(sheet, tasks) {
  const startRow = findFirstEmptyRow(sheet, 3);
  let row = startRow;

  tasks.forEach(task => {
    const date = new Date(task.created_at || Date.now());
    const text = task.description ? `${task.title} - ${task.description}` : task.title;

    sheet[XLSX.utils.encode_cell({ c: 1, r: row - 1 })] = { t: 'd', v: date, z: 'yyyy/m/d' };
    sheet[XLSX.utils.encode_cell({ c: 2, r: row - 1 })] = { t: 's', v: text };
    sheet[XLSX.utils.encode_cell({ c: 3, r: row - 1 })] = { t: 's', v: '' };
    sheet[XLSX.utils.encode_cell({ c: 4, r: row - 1 })] = { t: 's', v: '特になし' };
    sheet[XLSX.utils.encode_cell({ c: 5, r: row - 1 })] = { t: 's', v: 'なし' };

    row += 1;
  });

  const range = XLSX.utils.decode_range(sheet['!ref'] || 'A1');
  range.e.r = Math.max(range.e.r, row - 1);
  range.e.c = Math.max(range.e.c, 5);
  sheet['!ref'] = XLSX.utils.encode_range(range);
}

async function exportToSelectedFile() {
  if (!selectedWorkbook || !selectedFileHandle) {
    return null;
  }
  const sheetSelect = document.getElementById('export-sheet');
  const sheetName = sheetSelect.value || selectedWorkbook.SheetNames[0];
  if (!sheetName) {
    return null;
  }

  let sheet = selectedWorkbook.Sheets[sheetName];
  if (!sheet) {
    sheet = XLSX.utils.aoa_to_sheet([]);
    selectedWorkbook.SheetNames.push(sheetName);
    selectedWorkbook.Sheets[sheetName] = sheet;
  }

  const allTasks = await fetchTasks();
  const completedTasks = allTasks.filter(task => task.completed);
  appendCompletedTasksToSheet(sheet, completedTasks);

  const updatedArray = XLSX.write(selectedWorkbook, { bookType: 'xlsx', type: 'array' });
  const writable = await selectedFileHandle.createWritable();
  await writable.write(updatedArray);
  await writable.close();

  return { filename: selectedFileName || 'DailyReport.xlsx', count: completedTasks.length };
}

// Export completed tasks to Excel
document.getElementById('export-excel').addEventListener('click', async () => {
  const status = document.getElementById('export-status');
  status.textContent = 'Saving...';

  if (!selectedWorkbook || !selectedFileHandle) {
    status.textContent = 'Please select an Excel file first in File Settings.';
    return;
  }

  try {
    const result = await exportToSelectedFile();
    if (!result) {
      status.textContent = 'Choose a sheet and file first.';
      return;
    }
    status.textContent = `Saved ${result.count} completed tasks to ${result.filename}`;
  } catch (err) {
    status.textContent = 'Failed to save file.';
    console.error(err);
  }
});
