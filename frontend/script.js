window.HABITS_TRACKER_BUILD = "2027-01-01.1";
const API_BASE = "http://127.0.0.1:8000";
const THEME_KEY = "theme";
const POMO_STORAGE_KEY = "pomo";
const $ = (selector) => document.querySelector(selector);
const state = {
  username: "", habits: [], filter: "all", search: "", selectedIcon: "🌱", editingId: null, tasks: [], timeEntries: [], timeSummary: [], yearGoals: [],
  creatingTask: false,
  pendingHabitIds: new Set(),
  timer: { work: 50, rest: 10, cycles: 4, completed: 0, phase: "work", remaining: 3000, taskId: null, endAt: null, running: false, interval: null, audioContext: null },
  toastTimer: null
};
async function api(path, options={}) {
  const headers={"Content-Type":"application/json",...(options.headers||{})};
  const response=await fetch(API_BASE+path,{...options,headers,credentials:"include"});
  const raw=await response.text();let data=null;
  try{data=raw?JSON.parse(raw):null;}catch(_){data={detail:raw};}
  if(response.status===401){throw new Error("Сессия закончилась. Обнови вход в аккаунт.");}
  if(!response.ok)throw new Error(data?.detail||data?.message||("Ошибка API: "+response.status));
  return data;
}
function normalizeHabit(h){
  return {id:h.id,habitname:h.name??h.habitname??h.habit??"Без названия",description:h.description||"",category:h.category||"Другое",icon:h.icon||"🌱",doneDate:h.completed_today?todayKey():(h.completed_date||h.done_date||null),done:!!h.completed_today};
}
function parseEntryTimestamp(value){
  if(value===null||value===undefined||value==="")return null;
  if(typeof value==="number"){
    const timestamp=value<1000000000000?value*1000:value;
    return Number.isFinite(timestamp)?timestamp:null;
  }
  const raw=String(value).trim();
  const normalized=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw)?raw.replace(" ","T"):raw;
  const parsed=Date.parse(normalized);
  return Number.isFinite(parsed)?parsed:null;
}
function normalizeTask(task){
  return {
    id: task.id,
    name: String(task.name ?? task.task_name ?? "Без названия").trim() || "Без названия",
    archived: Boolean(task.is_archived ?? task.archived ?? false)
  };
}
function normalizeEntry(entry,index=0){
  return {
    id: entry.id ?? ("session-" + index),
    taskId: entry.task_id ?? entry.taskId ?? null,
    name: String(entry.task_name ?? entry.name ?? "Без названия").trim() || "Без названия",
    work: Math.max(0,Math.round(Number(entry.minutes ?? entry.work_minutes ?? 0) || 0)),
    source: String(entry.source ?? "manual"),
    updatedAt: parseEntryTimestamp(entry.created_at ?? entry.timestamp ?? entry.date)
  };
}
function formatTimeTotal(value){
  const minutes=Math.max(0,Math.round(Number(value)||0));
  const hours=Math.floor(minutes/60),rest=minutes%60;
  return hours?minutes+" min ("+hours+" h"+(rest?" "+rest+" min":"")+")":minutes+" min";
}
function formatHoursBreakdown(value){
  const minutes=Math.max(0,Math.round(Number(value)||0));
  const hours=Math.floor(minutes/60),rest=minutes%60;
  return hours?hours+" h"+(rest?" "+rest+" min":""):"";
}
function formatSessionDate(timestamp){
  if(timestamp===null||timestamp===undefined)return "Дата не указана";
  return new Intl.DateTimeFormat("ru-RU",{
    day:"numeric",month:"long",hour:"2-digit",minute:"2-digit"
  }).format(new Date(timestamp));
}
function pluralizeTasks(value){
  const n=value%100, last=value%10;
  return (last===1&&n!==11)?"задача":(last>=2&&last<=4&&(n<12||n>14))?"задачи":"задач";
}
function pluralizeSessions(value){
  const n=value%100, last=value%10;
  return (last===1&&n!==11)?"сессия":(last>=2&&last<=4&&(n<12||n>14))?"сессии":"сессий";
}
function todayKey() { const d = new Date(); return [d.getFullYear(), String(d.getMonth()+1).padStart(2,"0"), String(d.getDate()).padStart(2,"0")].join("-"); }
function escapeHtml(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" })[c]); }
function showToast(message, error) {
  const el = $("#toast"); el.textContent = message; el.classList.toggle("error", !!error); el.classList.add("show");
  clearTimeout(state.toastTimer); state.toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
}
function setTheme(theme) {
  document.body.dataset.theme = theme; localStorage.setItem(THEME_KEY, theme);
  $("#themeToggle use").setAttribute("href", theme === "dark" ? "#i-sun" : "#i-moon");
}
async function initUser() {
  // Пока backend не реализовал GET /me, интерфейс продолжит работать с запасным именем.
  state.username = "Мой аккаунт";
  try {
    const user = await api("/me");
    state.username = user?.username || state.username;
  } catch (error) {
    // 404 означает, что backend ещё не добавил /me. Остальные ошибки показываем.
    if (!String(error.message).includes("404")) {
      showToast("Не удалось загрузить профиль: " + error.message, true);
    }
  }
  $("#userName").textContent = state.username;
  $("#welcomeName").textContent = state.username === "Мой аккаунт" ? "друг" : state.username;
  $("#userAvatar").textContent = state.username === "Мой аккаунт" ? "Я" : state.username.charAt(0).toUpperCase();
}
function fmtMinutes(value) {
  const n = Math.max(0, Math.round(Number(value)||0)), h = Math.floor(n/60), m = n%60;
  if (!h) return n + " минут";
  const unit = h%10===1 && h%100!==11 ? "час" : (h%10>=2 && h%10<=4 && (h%100<12 || h%100>14) ? "часа" : "часов");
  return n + " минут (" + h + " " + unit + (m ? " " + m + " мин" : "") + ")";
}
function shortMinutes(value) { const n=Math.max(0,Math.round(Number(value)||0)),h=Math.floor(n/60),m=n%60; return h ? h+" ч"+(m?" "+m+" мин":"") : n+" мин"; }
function initDates() {
  const d=new Date();
  $("#todayLabel").textContent=new Intl.DateTimeFormat("ru-RU",{weekday:"long",day:"numeric",month:"long"}).format(d).toUpperCase();
  $("#currentDate").textContent=new Intl.DateTimeFormat("ru-RU",{day:"numeric",month:"long",year:"numeric"}).format(d);
}
async function loadData(){
  try {
    const habitsData = await api("/habits");
    const items = Array.isArray(habitsData) ? habitsData : (habitsData?.items || []);
    state.habits = items.map(normalizeHabit);
    renderHabits();
  } catch (error) {
    showToast("Не удалось загрузить привычки: " + error.message, true);
    return;
  }
  await loadTimeData();
}

async function loadTimeData(){
  let loadError = null;
  try {
    const tasksData = await api("/tasks");
    const taskItems = Array.isArray(tasksData) ? tasksData : (tasksData?.items || []);
    state.tasks = taskItems.map(normalizeTask);
  } catch (error) {
    loadError = error;
    state.tasks = [];
  }

  try {
    const entriesData = await api("/time-entries");
    const entryItems = Array.isArray(entriesData) ? entriesData : (entriesData?.items || []);
    state.timeEntries = entryItems.map(normalizeEntry);
  } catch (error) {
    loadError = loadError || error;
    state.timeEntries = [];
  }

  // Summary is useful for totals, but individual entries remain the source for history.
  try {
    const summaryData = await api("/time-entries/summary");
    state.timeSummary = Array.isArray(summaryData)
      ? summaryData
      : (summaryData?.items || summaryData?.tasks || []);
  } catch (_) {
    state.timeSummary = [];
  }

  renderTaskSelects();
  renderTime();
  if (loadError && !String(loadError.message).includes("404")) {
    showToast("Не удалось загрузить учёт времени: " + loadError.message, true);
  }
}

function renderTaskSelects(){
  const activeTasks = state.tasks.filter(task => !task.archived);
  const fill = (selector, placeholder) => {
    const element = $(selector);
    if (!element) return;
    const previous = element.value;
    element.innerHTML = '<option value="">' + escapeHtml(placeholder) + '</option>' +
      activeTasks.map(task => '<option value="' + escapeHtml(task.id) + '">' + escapeHtml(task.name) + '</option>').join("");
    if (activeTasks.some(task => String(task.id) === String(previous))) {
      element.value = previous;
    } else if (activeTasks.length) {
      element.value = String(activeTasks[0].id);
    }
  };
  fill("#pomoTaskId", activeTasks.length ? "Выбери задачу" : "Сначала создай задачу");
  fill("#timeTaskId", activeTasks.length ? "Выбери задачу" : "Сначала создай задачу");
  if (state.timer.taskId && activeTasks.some(task => String(task.id) === String(state.timer.taskId))) {
    $("#pomoTaskId").value = String(state.timer.taskId);
  }
  $("#pomoTaskId").disabled = state.timer.running ||
    (state.timer.phase === "work" && state.timer.remaining < state.timer.work * 60);
}

function isDone(h){return h.doneDate===todayKey();}
function visibleHabits(){
  const q=state.search.trim().toLocaleLowerCase("ru");
  return state.habits.filter(h=>{
    const done=isDone(h), ok=state.filter==="all"||(state.filter==="active"&&!done)||(state.filter==="done"&&done);
    return ok && (!q || (h.habitname+" "+h.description+" "+h.category).toLocaleLowerCase("ru").includes(q));
  });
}
function renderHabit(h){
  const done=isDone(h);
  return '<article class="habit-row '+(done?"completed":"")+'" data-habit-id="'+escapeHtml(h.id)+'">'+
    '<div class="habit-emoji">'+escapeHtml(h.icon)+'</div><div class="habit-copy"><div class="habit-title-line"><span class="habit-name">'+escapeHtml(h.habitname)+'</span><span class="habit-category">'+escapeHtml(h.category)+'</span></div>'+
    (h.description?'<div class="habit-description">'+escapeHtml(h.description)+'</div>':"")+'</div><div class="habit-actions">'+
    '<button class="habit-action toggle '+(done?"is-done":"")+'" type="button" data-action="toggle" '+(state.pendingHabitIds.has(String(h.id))?'disabled':'')+' aria-label="'+(done?"Снять отметку":"Отметить выполненной")+'" title="'+(done?"Снять отметку за сегодня":"Отметить выполнение за сегодня")+'"><svg class="icon"><use href="'+(done?"#i-refresh":"#i-check")+'"></use></svg><span>'+(done?"Готово":"Отметить")+'</span></button>'+
    '<button class="habit-action" type="button" data-action="edit" aria-label="Изменить привычку" title="Изменить привычку"><svg class="icon"><use href="#i-edit"></use></svg></button>'+
    '<button class="habit-action delete" type="button" data-action="delete" aria-label="Удалить привычку" title="Удалить привычку"><svg class="icon"><use href="#i-trash"></use></svg></button></div></article>';
}
function renderCategories(){
  const counts={};state.habits.forEach(h=>counts[h.category]=(counts[h.category]||0)+1);
  const entries=Object.entries(counts).sort((a,b)=>b[1]-a[1]);$("#categoryTotal").textContent=entries.length;
  if(!entries.length){$("#categoryList").innerHTML='<div class="category-placeholder">Категории появятся после добавления привычек.</div>';return;}
  const max=Math.max(...entries.map(e=>e[1]));
  $("#categoryList").innerHTML=entries.map(e=>'<div class="category-item"><div class="category-item-label"><span class="category-dot"></span>'+escapeHtml(e[0])+'</div><span class="category-item-count">'+e[1]+'</span><div class="category-bar"><span style="width:'+Math.round(e[1]/max*100)+'%"></span></div></div>').join("");
}
function renderHabits(){
  const total=state.habits.length,done=state.habits.filter(isDone).length,active=total-done,pct=total?Math.round(done/total*100):0;
  $("#totalHabits").textContent=total;$("#doneToday").textContent=done;$("#remaining").textContent=active;
  $("#progressValue").innerHTML=pct+'<span class="percent">%</span>';$("#progressBar").style.width=pct+"%";
  $("#navHabitCount").textContent=total;$("#allCount").textContent=total;$("#activeCount").textContent=active;$("#doneCount").textContent=done;
  document.querySelectorAll("[data-filter]").forEach(b=>{const selected=b.dataset.filter===state.filter;b.classList.toggle("active",selected);b.setAttribute("aria-pressed",String(selected));});
  const list=visibleHabits();$("#habitsList").innerHTML=list.map(renderHabit).join("");
  const empty=state.habits.length===0;$("#emptyState").classList.toggle("hidden",list.length>0);
  $("#emptyTitle").textContent=empty?"Здесь пока пусто":"Ничего не найдено";
  $("#emptyDescription").textContent=empty?"Добавь первую привычку — и начни создавать свою систему.":"Попробуй изменить поиск или фильтр.";
  $("#emptyCreateButton").classList.toggle("hidden",!empty);renderCategories();
}
function pickIcon(icon){state.selectedIcon=icon;document.querySelectorAll(".icon-choice").forEach(b=>b.classList.toggle("active",b.dataset.icon===icon));}
function openHabitModal(h){
  state.editingId=h?h.id:null;$("#habitForm").reset();
  $("#modalTitle").textContent=h?"Изменить привычку":"Новая привычка";
  $("#habitName").value=h?h.habitname:"";$("#habitDescription").value=h?h.description:"";
  $("#habitCategory").value=h?h.category:"Здоровье";pickIcon(h?h.icon:"🌱");
  $("#habitFormError").textContent="";$("#habitModal").classList.remove("hidden");document.body.classList.add("modal-open");
  setTimeout(()=>$("#habitName").focus(),30);
}
function closeHabitModal(){ $("#habitModal").classList.add("hidden");document.body.classList.remove("modal-open");state.editingId=null; }
async function saveHabit(event){
  event.preventDefault();const name=$("#habitName").value.trim();
  if(!name){$("#habitFormError").textContent="Введи название привычки.";return;}
  const data={name,description:$("#habitDescription").value.trim(),category:$("#habitCategory").value,icon:state.selectedIcon};
  const isEditing=state.editingId!==null;
  try{
    if(isEditing)await api("/habits/"+encodeURIComponent(state.editingId),{method:"PATCH",body:JSON.stringify(data)});
    else await api("/habits",{method:"POST",body:JSON.stringify(data)});
    await loadData();closeHabitModal();showToast(isEditing?"Привычка обновлена.":"Привычка добавлена.");
  }catch(error){$("#habitFormError").textContent=error.message;}
}
function updateHabitAfterToggle(id){
  const habit = state.habits.find(item => String(item.id) === String(id));
  if (!habit) return;

  const list = $("#habitsList");
  const row = Array.from(list.querySelectorAll("[data-habit-id]"))
    .find(item => item.dataset.habitId === String(id));
  const shouldShow = visibleHabits().some(item => String(item.id) === String(id));
  const done = isDone(habit);

  if (row && !shouldShow) {
    row.remove();
  } else if (!row && shouldShow) {
    const holder = document.createElement("div");
    holder.innerHTML = renderHabit(habit);
    const restoredRow = holder.firstElementChild;
    if (restoredRow) list.appendChild(restoredRow);
  } else if (row) {
    row.classList.toggle("completed", done);
    const button = row.querySelector('[data-action="toggle"]');
    if (button) {
      button.classList.toggle("is-done", done);
      button.disabled = state.pendingHabitIds.has(String(id));
      button.setAttribute("aria-label", done ? "Снять отметку" : "Отметить выполненной");
      button.title = done ? "Снять отметку за сегодня" : "Отметить выполнение за сегодня";
      button.innerHTML = '<svg class="icon"><use href="' + (done ? "#i-refresh" : "#i-check") + '"></use></svg><span>' + (done ? "Готово" : "Отметить") + '</span>';
    }
  }

  const total = state.habits.length;
  const completed = state.habits.filter(isDone).length;
  const active = total - completed;
  const percent = total ? Math.round(completed / total * 100) : 0;
  $("#totalHabits").textContent = total;
  $("#doneToday").textContent = completed;
  $("#remaining").textContent = active;
  $("#progressValue").innerHTML = percent + '<span class="percent">%</span>';
  $("#progressBar").style.width = percent + "%";
  $("#navHabitCount").textContent = total;
  $("#allCount").textContent = total;
  $("#activeCount").textContent = active;
  $("#doneCount").textContent = completed;

  document.querySelectorAll("[data-filter]").forEach(item => {
    const selected = item.dataset.filter === state.filter;
    item.classList.toggle("active", selected);
    item.setAttribute("aria-pressed", String(selected));
  });

  const visibleCount = list.querySelectorAll("[data-habit-id]").length;
  const noHabits = total === 0;
  $("#emptyState").classList.toggle("hidden", visibleCount > 0);
  $("#emptyTitle").textContent = noHabits ? "Здесь пока пусто" : "Ничего не найдено";
  $("#emptyDescription").textContent = noHabits
    ? "Добавь первую привычку — и начни создавать свою систему."
    : "Попробуй изменить поиск или фильтр.";
  $("#emptyCreateButton").classList.toggle("hidden", !noHabits);
}

async function toggleHabit(id){
  const habit = state.habits.find(item => String(item.id) === String(id));
  if (!habit || state.pendingHabitIds.has(String(id))) return;

  const previousDoneDate = habit.doneDate;
  state.pendingHabitIds.add(String(id));
  habit.doneDate = isDone(habit) ? null : todayKey();
  habit.done = habit.doneDate === todayKey();
  updateHabitAfterToggle(id);

  try {
    await api("/habits/" + encodeURIComponent(id) + "/toggle", { method: "POST" });
  } catch (error) {
    habit.doneDate = previousDoneDate;
    habit.done = previousDoneDate === todayKey();
    showToast(error.message, true);
  } finally {
    state.pendingHabitIds.delete(String(id));
    updateHabitAfterToggle(id);
  }
}
async function deleteHabit(id){
  const h=state.habits.find(x=>String(x.id)===String(id));if(!h||!confirm('Удалить привычку «'+h.habitname+'»?'))return;
  try{await api("/habits/"+encodeURIComponent(id),{method:"DELETE"});await loadData();showToast("Привычка удалена.");}
  catch(error){showToast(error.message,true);}
}
async function createTask(event){
  event?.preventDefault();
  if (state.creatingTask) return;
  const name = $("#newTaskName").value.trim();
  if (!name) {
    showToast("Введи название задачи.", true);
    $("#newTaskName").focus();
    return;
  }

  state.creatingTask = true;
  const button = $("#createTaskButton");
  button.disabled = true;
  const originalText = button.textContent;
  button.textContent = "Создаём…";

  try {
    const result = await api("/tasks", {method:"POST", body:JSON.stringify({name})});
    await loadTimeData();
    const createdId = result?.id ?? result?.task_id ??
      state.tasks.find(task => !task.archived && task.name.toLocaleLowerCase("ru") === name.toLocaleLowerCase("ru"))?.id;
    if (createdId !== undefined && createdId !== null) {
      $("#pomoTaskId").value = String(createdId);
      $("#timeTaskId").value = String(createdId);
    }
    $("#newTaskName").value = "";
    showToast("Задача создана.");
  } catch (error) {
    showToast("Не удалось создать задачу: " + error.message, true);
  } finally {
    state.creatingTask = false;
    button.disabled = false;
    button.innerHTML = '<svg class="icon"><use href="#i-plus"></use></svg>Создать';
  }
}

async function renameTask(taskId){
  const task = state.tasks.find(item => String(item.id) === String(taskId));
  if (!task) return;
  const nextName = prompt("Новое название задачи:", task.name);
  if (nextName === null) return;
  const name = nextName.trim();
  if (!name) { showToast("Название не может быть пустым.", true); return; }
  try {
    await api("/tasks/" + encodeURIComponent(taskId), {
      method:"PATCH",
      body:JSON.stringify({name})
    });
    await loadTimeData();
    showToast("Задача переименована.");
  } catch (error) {
    showToast("Не удалось переименовать задачу: " + error.message, true);
  }
}

async function archiveTask(taskId){
  const task = state.tasks.find(item => String(item.id) === String(taskId));
  if (!task) return;
  if (state.timer.taskId && String(state.timer.taskId) === String(taskId) &&
      (state.timer.running || (state.timer.phase === "work" && state.timer.remaining < state.timer.work * 60))) {
    showToast("Сначала заверши или сбрось текущий рабочий интервал.", true);
    return;
  }
  if (!confirm("Архивировать задачу «" + task.name + "»? История занятий останется.")) return;
  try {
    await api("/tasks/" + encodeURIComponent(taskId), {method:"DELETE"});
    if (String(state.timer.taskId) === String(taskId)) state.timer.taskId = null;
    await loadTimeData();
    showToast("Задача отправлена в архив. История сохранена.");
  } catch (error) {
    showToast("Не удалось архивировать задачу: " + error.message, true);
  }
}

async function deleteTimeEntry(entryId){
  if (!confirm("Удалить эту запись времени?")) return;
  try {
    await api("/time-entries/" + encodeURIComponent(entryId), {method:"DELETE"});
    await loadTimeData();
    showToast("Запись удалена.");
  } catch (error) {
    showToast("Не удалось удалить запись: " + error.message, true);
  }
}

async function addTime(taskId,work,source,silent){
  const minutes = Math.max(0,Math.round(Number(work)||0));
  if (!taskId || minutes < 1 || minutes > 1440) {
    if (!silent) showToast("Выбери задачу и укажи от 1 до 1440 минут.", true);
    return false;
  }
  try {
    await api("/time-entries", {
      method:"POST",
      body:JSON.stringify({task_id:Number(taskId),minutes,source})
    });
    await loadTimeData();
    const task = state.tasks.find(item => String(item.id) === String(taskId));
    if (!silent) showToast("Добавлено " + minutes + " мин. в задачу «" + (task?.name || "выбранная задача") + "».");
    return true;
  } catch (error) {
    showToast("Не удалось сохранить время: " + error.message, true);
    return false;
  }
}

function getTaskMinutes(taskId, fallbackEntries){
  const summary = state.timeSummary.find(item =>
    String(item.task_id ?? item.id) === String(taskId)
  );
  const summaryMinutes = Number(summary?.total_minutes ?? summary?.minutes);
  if (Number.isFinite(summaryMinutes) && summaryMinutes >= 0) return summaryMinutes;
  return fallbackEntries.reduce((sum,entry) => sum + entry.work,0);
}

function renderTime(){
  const taskById = new Map(state.tasks.map(task => [String(task.id),task]));
  const grouped = new Map();
  state.timeEntries.forEach((entry,index) => {
    const key = entry.taskId !== null && entry.taskId !== undefined
      ? "id:" + String(entry.taskId)
      : "name:" + String(entry.name || "Без названия").toLocaleLowerCase("ru");
    if (!grouped.has(key)) {
      const knownTask = entry.taskId !== null ? taskById.get(String(entry.taskId)) : null;
      grouped.set(key,{
        id:entry.taskId,
        name:knownTask?.name || entry.name || ("Задача " + entry.taskId),
        sessions:[]
      });
    }
    grouped.get(key).sessions.push({...entry,_order:index});
  });

  const allSessions = state.timeEntries;
  const totalFromEntries = allSessions.reduce((sum,entry) => sum + entry.work,0);
  const totalFromSummary = state.timeSummary.reduce((sum,item) =>
    sum + Math.max(0,Number(item.total_minutes ?? item.minutes ?? 0) || 0),0);
  const totalMinutes = state.timeSummary.length ? totalFromSummary : totalFromEntries;
  const groups = Array.from(grouped.values()).sort((a,b) => a.name.localeCompare(b.name,"ru"));

  $("#trackedTotal").textContent = formatTimeTotal(totalMinutes);
  $("#recordsCount").textContent = allSessions.length + " " + pluralizeSessions(allSessions.length);

  const activeTasks = state.tasks.filter(task => !task.archived);
  if (!activeTasks.length) {
    $("#taskList").innerHTML = '<div class="records-empty">Создай первую задачу, например Backend, ЕГЭ или Шахматы.</div>';
  } else {
    $("#taskList").innerHTML = activeTasks.map(task => {
      const related = allSessions.filter(entry => String(entry.taskId) === String(task.id));
      const total = getTaskMinutes(task.id,related);
      return '<div class="task-manage-row">' +
        '<div class="task-manage-copy"><strong>' + escapeHtml(task.name) + '</strong><span>' +
        formatTimeTotal(total) + '</span></div>' +
        '<div class="task-manage-actions">' +
        '<button type="button" data-task-action="rename" data-task-id="' + escapeHtml(task.id) + '">Переименовать</button>' +
        '<button type="button" data-task-action="archive" data-task-id="' + escapeHtml(task.id) + '">В архив</button>' +
        '</div></div>';
    }).join("");
  }

  if (!groups.length) {
    $("#timeRecords").innerHTML = '<div class="records-empty">После занятий здесь появятся отдельные сессии с датой, длительностью и источником записи.</div>';
    return;
  }

  $("#timeRecords").innerHTML = groups.map(group => {
    const sessions = group.sessions.sort((a,b) => {
      if (a.updatedAt === null && b.updatedAt === null) return b._order-a._order;
      if (a.updatedAt === null) return 1;
      if (b.updatedAt === null) return -1;
      return b.updatedAt-a.updatedAt;
    });
    const total = sessions.reduce((sum,session) => sum + session.work,0);
    return '<article class="time-record">' +
      '<div class="task-record-top">' +
        '<div class="task-record-label"><strong>' + escapeHtml(group.name) + '</strong><span>' +
          sessions.length + ' ' + pluralizeSessions(sessions.length) + '</span></div>' +
        '<div class="task-record-total"><strong>' + total + ' min</strong>' +
          (total >= 60 ? '<span>' + formatHoursBreakdown(total) + '</span>' : '') + '</div>' +
      '</div>' +
      '<div class="session-list">' + sessions.map(session =>
        '<div class="session-row">' +
          '<div class="session-copy"><strong>' + session.work + ' мин' +
            '<span class="session-source">' + (session.source === "pomodoro" ? "Pomodoro" : "Вручную") + '</span></strong>' +
            '<span>' + escapeHtml(formatSessionDate(session.updatedAt)) + '</span></div>' +
          (String(session.id).startsWith("session-") ? '' :
            '<button class="session-delete" type="button" data-entry-id="' + escapeHtml(session.id) + '">Удалить</button>') +
        '</div>'
      ).join("") + '</div>' +
    '</article>';
  }).join("");
}
function persistTimer(){localStorage.setItem(POMO_STORAGE_KEY,JSON.stringify({work:state.timer.work,rest:state.timer.rest,cycles:state.timer.cycles}));}
function updateTimer(){
  const m=Math.floor(state.timer.remaining/60),s=state.timer.remaining%60;
  $("#timerDisplay").textContent=String(m).padStart(2,"0")+":"+String(s).padStart(2,"0");
  $("#timerPhase").textContent=state.timer.phase==="rest"?"ОТДЫХ":state.timer.phase==="transition"?"ПЕРЕХОД":state.timer.phase==="done"?"ГОТОВО":"РАБОТА";
  $("#timerRound").textContent=state.timer.phase==="done"?"Все подходы завершены":state.timer.phase==="transition"?"Отдых начнётся через 5 секунд":state.timer.phase==="rest"?"Отдых после подхода "+state.timer.completed+" из "+state.timer.cycles:"Подход "+Math.min(state.timer.completed+1,state.timer.cycles)+" из "+state.timer.cycles;
  $("#timerRing").classList.toggle("is-rest",state.timer.phase==="rest"||state.timer.phase==="transition");$("#timerRing").classList.toggle("is-done",state.timer.phase==="done");
  $("#timerStart").disabled=state.timer.running||state.timer.phase==="done";$("#timerPause").disabled=!state.timer.running;
  $("#pomoTaskId").disabled=state.timer.running || (state.timer.phase==="work" && state.timer.remaining<state.timer.work*60);
}
function stopTimerClock(){
  state.timer.running=false;clearInterval(state.timer.interval);state.timer.interval=null;state.timer.endAt=null;
}
function runTimerClock(){
  state.timer.running=true;state.timer.endAt=Date.now()+state.timer.remaining*1000;state.timer.interval=setInterval(tickTimer,250);
}
function prepareTimerAudio(){
  const AudioContextClass=window.AudioContext||window.webkitAudioContext;
  if(!AudioContextClass)return;
  try{
    if(!state.timer.audioContext)state.timer.audioContext=new AudioContextClass();
    if(state.timer.audioContext.state==="suspended")state.timer.audioContext.resume().catch(()=>{});
  }catch(_){}
}
function playTimerSignal(){
  const audio=state.timer.audioContext;if(!audio)return;
  try{
    if(audio.state==="suspended")audio.resume().catch(()=>{});
    const now=audio.currentTime,oscillator=audio.createOscillator(),gain=audio.createGain();
    oscillator.type="sine";oscillator.frequency.setValueAtTime(880,now);oscillator.frequency.setValueAtTime(660,now+0.23);
    gain.gain.setValueAtTime(0.0001,now);gain.gain.exponentialRampToValueAtTime(0.16,now+0.025);
    gain.gain.setValueAtTime(0.16,now+0.14);gain.gain.exponentialRampToValueAtTime(0.0001,now+0.18);
    gain.gain.setValueAtTime(0.0001,now+0.23);gain.gain.exponentialRampToValueAtTime(0.16,now+0.255);
    gain.gain.setValueAtTime(0.16,now+0.38);gain.gain.exponentialRampToValueAtTime(0.0001,now+0.43);
    oscillator.connect(gain);gain.connect(audio.destination);oscillator.start(now);oscillator.stop(now+0.46);
  }catch(_){}
}
function resetTimer(notify){
  stopTimerClock();state.timer.completed=0;state.timer.phase="work";state.timer.remaining=state.timer.work*60;state.timer.taskId=null;
  $("#timerStatus").textContent="Готов к началу";updateTimer();if(notify)showToast("Таймер сброшен.");
}
function setPreset(value){
  if(value==="custom"){
    $("#customTimeRow").classList.remove("hidden");
    state.timer.work=Math.max(1,Math.min(240,Number($("#pomoWorkMinutes").value)||50));
    state.timer.rest=Math.max(1,Math.min(120,Number($("#pomoRestMinutes").value)||10));
  }else{
    const vals=value.split("-").map(Number);state.timer.work=vals[0];state.timer.rest=vals[1];
    $("#pomoWorkMinutes").value=vals[0];$("#pomoRestMinutes").value=vals[1];$("#customTimeRow").classList.add("hidden");
  }
  document.querySelectorAll("[data-preset]").forEach(b=>b.classList.toggle("active",b.dataset.preset===value));
  resetTimer(false);
}
function phaseFinished(){
  stopTimerClock();
  if(state.timer.phase==="work"){
    const taskId = state.timer.taskId;
    if (!taskId) {
      state.timer.phase="done";
      state.timer.remaining=0;
      $("#timerStatus").textContent="Не выбрана задача. Выбери её и сбрось таймер.";
      showToast("Не удалось сохранить Pomodoro: не выбрана задача.",true);
      updateTimer();
      return;
    }
    void addTime(taskId,state.timer.work,"pomodoro",true);
    state.timer.completed++;
    playTimerSignal();
    state.timer.phase="transition";state.timer.remaining=5;
    $("#timerStatus").textContent="Работа завершена. Отдых начнётся через 5 секунд.";
    showToast("Рабочий интервал завершён.");
    runTimerClock();
  }else if(state.timer.phase==="transition"){
    state.timer.phase="rest";state.timer.remaining=state.timer.rest*60;
    $("#timerStatus").textContent="Идёт отдых.";
    showToast("Начался отдых.");
    runTimerClock();
  }else if(state.timer.phase==="rest"){
    if(state.timer.completed>=state.timer.cycles){
      state.timer.phase="done";state.timer.remaining=0;
      $("#timerStatus").textContent="Отлично! Все подходы завершены.";
      showToast("Все подходы завершены. Рабочее время сохранено.");
    }else{
      state.timer.phase="work";state.timer.remaining=state.timer.work*60;state.timer.taskId=null;
      $("#timerStatus").textContent="Отдых закончен. Выбери задачу для следующего подхода и нажми «Старт».";
      showToast("Отдых завершён.");
    }
  }
  updateTimer();
}
function tickTimer(){
  if(!state.timer.running||!state.timer.endAt)return;
  state.timer.remaining=Math.max(0,Math.ceil((state.timer.endAt-Date.now())/1000));
  if(state.timer.remaining===0)phaseFinished();else updateTimer();
}
function startTimer(){
  if(state.timer.running)return;
  state.timer.cycles=Math.max(1,Math.min(20,Number($("#pomoCycles").value)||4));
  state.timer.work=Math.max(1,Math.min(240,Number($("#pomoWorkMinutes").value)||state.timer.work));
  state.timer.rest=Math.max(1,Math.min(120,Number($("#pomoRestMinutes").value)||state.timer.rest));
  if(state.timer.phase==="done")resetTimer(false);
  if(state.timer.phase==="work" && !state.timer.taskId){
    const selectedTaskId = $("#pomoTaskId").value;
    if(!selectedTaskId){
      showToast("Сначала создай задачу и выбери её для Pomodoro.",true);
      return;
    }
    state.timer.taskId = selectedTaskId;
  }
  if(state.timer.phase==="work" && state.timer.remaining===state.timer.work*60){
    const selectedTaskId = $("#pomoTaskId").value;
    if(selectedTaskId) state.timer.taskId = selectedTaskId;
  }
  persistTimer();prepareTimerAudio();runTimerClock();
  const phaseName=state.timer.phase==="rest"?"отдых":state.timer.phase==="transition"?"переход к отдыху":"работа";
  $("#timerStatus").textContent="Идёт "+phaseName+".";updateTimer();
}
function pauseTimer(){
  if(!state.timer.running)return;tickTimer();if(!state.timer.running)return;
  state.timer.running=false;state.timer.endAt=null;clearInterval(state.timer.interval);state.timer.interval=null;
  $("#timerStatus").textContent="Таймер на паузе";updateTimer();
}
function loadTimerSettings(){
  try{
    const data=JSON.parse(localStorage.getItem(POMO_STORAGE_KEY)||"null");
    if(data){
      state.timer.work=Math.max(1,Math.min(240,Number(data.work)||50));state.timer.rest=Math.max(1,Math.min(120,Number(data.rest)||10));
      state.timer.cycles=Math.max(1,Math.min(20,Number(data.cycles)||4));
    }
  }catch(_){}
  $("#pomoWorkMinutes").value=state.timer.work;$("#pomoRestMinutes").value=state.timer.rest;$("#pomoCycles").value=state.timer.cycles;
  if(state.timer.work===45&&state.timer.rest===15)setPreset("45-15");
  else if(state.timer.work===50&&state.timer.rest===10)setPreset("50-10");
  else{state.timer.remaining=state.timer.work*60;$("#customTimeRow").classList.remove("hidden");document.querySelectorAll("[data-preset]").forEach(b=>b.classList.toggle("active",b.dataset.preset==="custom"));}
  updateTimer();
}

async function loadYearGoals(){
  const currentYear = Number($("#yearGoalYear").value) || new Date().getFullYear();
  $("#goalsYearLabel").textContent = "Цели на " + currentYear;
  $("#yearGoalList").innerHTML = '<div class="records-empty">Загружаем цели…</div>';

  try {
    const data = await api("/year-goals?year=" + encodeURIComponent(currentYear));
    const items = Array.isArray(data) ? data : (data?.items || data?.goals || []);
    state.yearGoals = items;
    renderYearGoals();
  } catch (error) {
    state.yearGoals = [];
    if (String(error.message).includes("404")) {
      $("#yearGoalList").innerHTML = '<div class="records-empty">Список целей пока недоступен. Добавь на backend ручку GET /year-goals.</div>';
    } else {
      $("#yearGoalList").innerHTML = '<div class="records-empty">Не удалось загрузить цели: ' + escapeHtml(error.message) + '</div>';
      showToast("Не удалось загрузить цели: " + error.message, true);
    }
  }
}

function renderYearGoals(){
  const currentYear = Number($("#yearGoalYear").value) || new Date().getFullYear();
  $("#goalsYearLabel").textContent = "Цели на " + currentYear;
  const goals = state.yearGoals.filter(goal => Number(goal.year) === currentYear);

  if (!goals.length) {
    $("#yearGoalList").innerHTML = '<div class="records-empty">Пока нет целей на этот год. Добавь первую выше.</div>';
    return;
  }

  $("#yearGoalList").innerHTML = goals.map(goal => {
    const title = goal.title ?? goal.name ?? "Без названия";
    return '<article class="year-goal-row ' + (goal.is_completed ? 'goal-completed' : '') + '">' +
      '<label class="year-goal-check"><input type="checkbox" data-goal-toggle="' + escapeHtml(goal.id) + '" ' + (goal.is_completed ? 'checked' : '') + '><span></span></label>' +
      '<div class="year-goal-copy"><strong>' + escapeHtml(title) + '</strong>' +
      (goal.description ? '<p>' + escapeHtml(goal.description) + '</p>' : '') + '</div>' +
      '<button class="goal-delete" type="button" data-goal-delete="' + escapeHtml(goal.id) + '" aria-label="Удалить цель">Удалить</button>' +
    '</article>';
  }).join("");
}

async function createYearGoal(event){
  event.preventDefault();
  const title = $("#yearGoalTitle").value.trim();
  const description = $("#yearGoalDescription").value.trim();
  const year = Number($("#yearGoalYear").value);

  if (!title || !Number.isInteger(year) || year < 2000 || year > 2100) {
    showToast("Проверь название цели и год.", true);
    return;
  }

  const submitButton = $("#yearGoalForm").querySelector('button[type="submit"]');
  submitButton.disabled = true;

  try {
    // POST /year-goals принимает name, description и year по текущей YearGoalSchema.
    await api("/year-goals", {
      method: "POST",
      body: JSON.stringify({
        name: title,
        description: description || null,
        year: String(year)
      })
    });

    $("#yearGoalForm").reset();
    $("#yearGoalYear").value = String(year);
    await loadYearGoals();
    showToast("Запрос на добавление цели отправлен.");
  } catch (error) {
    showToast("Не удалось добавить цель: " + error.message, true);
  } finally {
    submitButton.disabled = false;
  }
}

async function toggleYearGoal(id, completed){
  const input = $("#yearGoalList").querySelector('[data-goal-toggle="' + CSS.escape(String(id)) + '"]');
  if (input) input.disabled = true;

  try {
    await api("/year-goals/" + encodeURIComponent(id), {
      method: "PATCH",
      body: JSON.stringify({is_completed: completed})
    });
    await loadYearGoals();
    showToast(completed ? "Цель отмечена выполненной." : "Отметка о выполнении снята.");
  } catch (error) {
    if (input) {
      input.checked = !completed;
      input.disabled = false;
    }
    showToast("Не удалось изменить цель: " + error.message, true);
  }
}

async function deleteYearGoal(id){
  const goal = state.yearGoals.find(item => String(item.id) === String(id));
  const title = goal?.title ?? goal?.name ?? "эту цель";
  if (!goal || !confirm('Удалить цель «' + title + '»?')) return;

  const button = $("#yearGoalList").querySelector('[data-goal-delete="' + CSS.escape(String(id)) + '"]');
  if (button) button.disabled = true;

  try {
    await api("/year-goals/" + encodeURIComponent(id), {method: "DELETE"});
    await loadYearGoals();
    showToast("Цель удалена.");
  } catch (error) {
    if (button) button.disabled = false;
    showToast("Не удалось удалить цель: " + error.message, true);
  }
}

function initEvents(){
  $("#yearGoalForm").addEventListener("submit",createYearGoal);
  $("#yearGoalYear").value=String(new Date().getFullYear());
  $("#yearGoalYear").addEventListener("change",loadYearGoals);
  $("#yearGoalList").addEventListener("change",event=>{
    const input=event.target.closest("[data-goal-toggle]");
    if(input)toggleYearGoal(input.dataset.goalToggle,input.checked);
  });
  $("#yearGoalList").addEventListener("click",event=>{
    const button=event.target.closest("[data-goal-delete]");
    if(button)deleteYearGoal(button.dataset.goalDelete);
  });

  $("#themeToggle").addEventListener("click",()=>setTheme(document.body.dataset.theme==="dark"?"light":"dark"));
  $("#openCreateButton").addEventListener("click",()=>openHabitModal(null));$("#emptyCreateButton").addEventListener("click",()=>openHabitModal(null));
  $("#closeModalButton").addEventListener("click",closeHabitModal);$("#cancelModalButton").addEventListener("click",closeHabitModal);
  $("#habitModal").addEventListener("click",e=>{if(e.target===$("#habitModal"))closeHabitModal();});$("#habitForm").addEventListener("submit",saveHabit);
  $("#habitSearch").addEventListener("input",e=>{state.search=e.target.value;renderHabits();});
  document.querySelectorAll("[data-filter]").forEach(b=>b.addEventListener("click",()=>{state.filter=b.dataset.filter;renderHabits();}));
  $("#iconPicker").addEventListener("click",e=>{const b=e.target.closest("[data-icon]");if(b)pickIcon(b.dataset.icon);});
  // Обрабатываем действия привычек на этапе перехвата до любых обработчиков страницы.
  document.addEventListener("click", e => {
    const target = e.target instanceof Element ? e.target : e.target?.parentElement;
    const button = target?.closest('#habitsList [data-action]');
    if (!button) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    const row = button.closest("[data-habit-id]");
    if (!row) return;
    const id = row.dataset.habitId;

    if (button.dataset.action === "toggle") toggleHabit(id);
    if (button.dataset.action === "delete") deleteHabit(id);
    if (button.dataset.action === "edit") {
      const habit = state.habits.find(item => String(item.id) === String(id));
      if (habit) openHabitModal(habit);
    }
  }, true);
  $("#createTaskButton").addEventListener("click",createTask);
  $("#newTaskName").addEventListener("keydown",event=>{
    if(event.key==="Enter"){
      event.preventDefault();
      createTask(event);
    }
  });
  $("#taskList").addEventListener("click",event=>{
    const button=event.target.closest("[data-task-action]");
    if(!button)return;
    const id=button.dataset.taskId;
    if(button.dataset.taskAction==="rename")renameTask(id);
    if(button.dataset.taskAction==="archive")archiveTask(id);
  });
  $("#timeRecords").addEventListener("click",event=>{
    const button=event.target.closest("[data-entry-id]");
    if(button)deleteTimeEntry(button.dataset.entryId);
  });
  $("#timeEntryForm").addEventListener("submit",async event=>{
    event.preventDefault();
    const taskId=$("#timeTaskId").value;
    const minutes=Number($("#workMinutes").value);
    if(!taskId||!Number.isInteger(minutes)||minutes<1||minutes>1440){
      showToast("Выбери задачу и укажи целое число минут от 1 до 1440.",true);
      return;
    }
    if(await addTime(taskId,minutes,"manual",false)){
      $("#workMinutes").value=30;
    }
  });
  document.querySelectorAll("[data-preset]").forEach(b=>b.addEventListener("click",()=>setPreset(b.dataset.preset)));
  $("#pomoWorkMinutes").addEventListener("change",()=>{if(!$("#customTimeRow").classList.contains("hidden"))setPreset("custom");});
  $("#pomoRestMinutes").addEventListener("change",()=>{if(!$("#customTimeRow").classList.contains("hidden"))setPreset("custom");});
  $("#pomoCycles").addEventListener("change",()=>{state.timer.cycles=Math.max(1,Math.min(20,Number($("#pomoCycles").value)||4));$("#pomoCycles").value=state.timer.cycles;persistTimer();updateTimer();});
  $("#timerStart").addEventListener("click",startTimer);$("#timerPause").addEventListener("click",pauseTimer);$("#timerReset").addEventListener("click",()=>resetTimer(true));
  $("#logoutButton").addEventListener("click",()=>{pauseTimer();location.href="auth.html";});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!$("#habitModal").classList.contains("hidden"))closeHabitModal();});
  document.querySelectorAll(".nav-link[href^='#']").forEach(link=>link.addEventListener("click",()=>{document.querySelectorAll(".nav-link[href^='#']").forEach(item=>item.classList.remove("active"));link.classList.add("active");}));
}
async function init(){
  setTheme(localStorage.getItem(THEME_KEY)||"dark");
  initDates();
  initEvents();
  loadTimerSettings();
  await initUser();
  await loadYearGoals();
  await loadData();
}
document.addEventListener("DOMContentLoaded",init);
