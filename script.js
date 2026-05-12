const templateTitle = document.getElementById("templateTitle");
const templateBody = document.getElementById("templateBody");
const saveTemplateBtn = document.getElementById("saveTemplateBtn");
const templateList = document.getElementById("templateList");
const favoriteTemplateBtn = document.getElementById("favoriteTemplateBtn");
const updateTemplateBtn = document.getElementById("updateTemplateBtn");
const deleteTemplateBtn = document.getElementById("deleteTemplateBtn");
const templateLengthInfo = document.getElementById("templateLengthInfo");
const recentTemplates = document.getElementById("recentTemplates");

const excelPasteInput = document.getElementById("excelPasteInput");
const parseExcelBtn = document.getElementById("parseExcelBtn");
const recipientInputBody = document.getElementById("recipientInputBody");
const addRecipientRowBtn = document.getElementById("addRecipientRowBtn");
const loadRecipientsBtn = document.getElementById("loadRecipientsBtn");
const recipientCount = document.getElementById("recipientCount");
const recipientTableBody = document.getElementById("recipientTableBody");

const sendAllBtn = document.getElementById("sendAllBtn");
const clearSendHistoryBtn = document.getElementById("clearSendHistoryBtn");
const sendHistorySearch = document.getElementById("sendHistorySearch");
const sendHistorySearchHint = document.getElementById("sendHistorySearchHint");
const sendHistoryList = document.getElementById("sendHistoryList");

const previewModal = document.getElementById("previewModal");
const previewSummary = document.getElementById("previewSummary");
const previewList = document.getElementById("previewList");
const cancelPreviewBtn = document.getElementById("cancelPreviewBtn");
const confirmSendBtn = document.getElementById("confirmSendBtn");

const infoModal = document.getElementById("infoModal");
const infoModalTitle = document.getElementById("infoModalTitle");
const infoModalMessage = document.getElementById("infoModalMessage");
const closeInfoModalBtn = document.getElementById("closeInfoModalBtn");

let recipients = [];
let currentTemplateId = "";

const STORAGE_KEY = "sms_templates_v2";
const SEND_HISTORY_STORAGE_KEY = "sms_send_history_v1";

/** @type {{ id: string, at: number, atDisplay: string, status: string, name: string, organization: string, phone: string, templateTitle: string, message: string }[]} */
let sendHistoryRecords = [];

function getTemplates() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch (error) {
    return [];
  }
}

function saveTemplates(templates) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(templates));
}

function findDuplicateTemplate(templates, title, body, excludeId = "") {
  return templates.find(
    (t) => t.id !== excludeId && t.title === title && t.body === body
  );
}

function loadSendHistoryFromStorage() {
  try {
    const raw = localStorage.getItem(SEND_HISTORY_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    sendHistoryRecords = Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    sendHistoryRecords = [];
  }
}

function persistSendHistory() {
  localStorage.setItem(SEND_HISTORY_STORAGE_KEY, JSON.stringify(sendHistoryRecords));
}

function normalizeDigitsOnly(text) {
  return String(text || "").replace(/\D/g, "");
}

function historyRecordMatches(record, rawQuery) {
  const q = (rawQuery || "").trim();
  if (!q) {
    return true;
  }
  const fields = [
    record.name,
    record.organization,
    record.templateTitle,
    record.message,
    record.phone,
    record.atDisplay,
    record.status,
  ].map((x) => String(x ?? ""));
  if (fields.some((h) => h.includes(q))) {
    return true;
  }
  const qDigits = normalizeDigitsOnly(q);
  if (qDigits.length >= 2) {
    return normalizeDigitsOnly(record.phone).includes(qDigits);
  }
  return false;
}

function formatHistoryLine(record) {
  const title = record.templateTitle || "(제목 없음)";
  return `[${record.atDisplay}] ${record.status} | 제목: ${title} | ${record.name}/${record.organization}(${record.phone}): ${record.message}`;
}

function updateSendHistorySearchHint(visibleCount, totalCount) {
  if (!sendHistorySearchHint) {
    return;
  }
  const q = (sendHistorySearch?.value || "").trim();
  if (totalCount === 0) {
    sendHistorySearchHint.textContent = "저장된 발송 내역이 없습니다.";
    return;
  }
  if (!q) {
    sendHistorySearchHint.textContent = `총 ${totalCount}건`;
    return;
  }
  sendHistorySearchHint.textContent =
    visibleCount === totalCount
      ? `검색어 "${q}" — 전체 ${totalCount}건 모두 일치`
      : `검색어 "${q}" — ${visibleCount}건 표시 (전체 ${totalCount}건)`;
}

function renderSendHistoryList() {
  sendHistoryList.innerHTML = "";
  const query = sendHistorySearch?.value ?? "";
  const totalCount = sendHistoryRecords.length;
  const filtered = sendHistoryRecords.filter((r) => historyRecordMatches(r, query));
  filtered.forEach((record) => {
    const li = document.createElement("li");
    li.textContent = formatHistoryLine(record);
    sendHistoryList.appendChild(li);
  });
  updateSendHistorySearchHint(filtered.length, totalCount);
}

function getByteLength(text) {
  return new Blob([text]).size;
}

function getMessageType(text) {
  const byteLength = getByteLength(text);
  if (byteLength <= 90) {
    return { type: "SMS", byteLength };
  }
  if (byteLength <= 2000) {
    return { type: "LMS", byteLength };
  }
  return { type: "MMS", byteLength };
}

function updateTemplateLengthInfo() {
  const info = getMessageType(templateBody.value);
  templateLengthInfo.textContent = `길이: ${info.byteLength}byte | 타입: ${info.type}`;
}

function formatProfessorName(name) {
  const trimmed = (name || "").trim();
  if (!trimmed) {
    return "";
  }
  if (
    trimmed.includes("교수님") ||
    trimmed.includes("박사님") ||
    trimmed.includes("선생님")
  ) {
    return trimmed;
  }
  return `${trimmed} 교수님`;
}

function applyTemplate(content, recipient) {
  return content
    .replaceAll("{{이름}}", formatProfessorName(recipient.name))
    .replaceAll("{{소속}}", recipient.organization || "");
}

function normalizeKoreanMobileNumber(rawPhone) {
  return (rawPhone || "").replaceAll("-", "").trim();
}

function isValidKoreanMobileNumber(normalizedPhone) {
  if (!/^\d+$/.test(normalizedPhone)) {
    return false;
  }
  if (!/^01[016789]/.test(normalizedPhone)) {
    return false;
  }
  return normalizedPhone.length === 10 || normalizedPhone.length === 11;
}

function showInfoModal(message, title = "안내") {
  infoModalTitle.textContent = title;
  infoModalMessage.textContent = message;
  infoModal.classList.remove("hidden");
}

function closeInfoModal() {
  infoModal.classList.add("hidden");
}

function markTemplateAsUsed(id) {
  const templates = getTemplates();
  const found = templates.find((item) => item.id === id);
  if (!found) {
    return;
  }
  found.lastUsedAt = Date.now();
  saveTemplates(templates);
}

function renderRecentTemplates() {
  const templates = getTemplates()
    .sort((a, b) => {
      if (Boolean(b.favorite) !== Boolean(a.favorite)) {
        return Number(Boolean(b.favorite)) - Number(Boolean(a.favorite));
      }
      return (b.lastUsedAt || 0) - (a.lastUsedAt || 0);
    })
    .slice(0, 5);

  recentTemplates.innerHTML = "";
  templates.forEach((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "chip";
    button.textContent = `${item.favorite ? "★" : "☆"} ${item.title}`;
    button.addEventListener("click", () => {
      templateList.value = item.id;
      templateList.dispatchEvent(new Event("change"));
    });
    recentTemplates.appendChild(button);
  });
}

function renderTemplateOptions() {
  const templates = getTemplates().sort((a, b) => {
    if (Boolean(b.favorite) !== Boolean(a.favorite)) {
      return Number(Boolean(b.favorite)) - Number(Boolean(a.favorite));
    }
    return (b.lastUsedAt || 0) - (a.lastUsedAt || 0);
  });

  templateList.innerHTML = '<option value="">템플릿을 선택하세요</option>';
  templates.forEach((item) => {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = `${item.favorite ? "★ " : ""}${item.title}`;
    templateList.appendChild(option);
  });

  renderRecentTemplates();
}

function createRecipientInputRow(name = "", organization = "", phone = "") {
  const tr = document.createElement("tr");

  const nameTd = document.createElement("td");
  const nameInput = document.createElement("input");
  nameInput.type = "text";
  nameInput.placeholder = "이름";
  nameInput.value = name;
  nameTd.appendChild(nameInput);

  const organizationTd = document.createElement("td");
  const organizationInput = document.createElement("input");
  organizationInput.type = "text";
  organizationInput.placeholder = "소속";
  organizationInput.value = organization;
  organizationTd.appendChild(organizationInput);

  const phoneTd = document.createElement("td");
  const phoneInput = document.createElement("input");
  phoneInput.type = "text";
  phoneInput.placeholder = "전화번호";
  phoneInput.value = phone;
  phoneTd.appendChild(phoneInput);

  const actionTd = document.createElement("td");
  actionTd.className = "row-actions";
  const removeBtn = document.createElement("button");
  removeBtn.type = "button";
  removeBtn.className = "remove-row-btn";
  removeBtn.textContent = "삭제";
  removeBtn.addEventListener("click", () => {
    tr.remove();
    if (recipientInputBody.children.length === 0) {
      recipientInputBody.appendChild(createRecipientInputRow());
    }
  });
  actionTd.appendChild(removeBtn);

  tr.appendChild(nameTd);
  tr.appendChild(organizationTd);
  tr.appendChild(phoneTd);
  tr.appendChild(actionTd);
  return tr;
}

function renderRecipients() {
  recipientTableBody.innerHTML = "";

  recipients.forEach((person, index) => {
    const tr = document.createElement("tr");

    const nameTd = document.createElement("td");
    nameTd.textContent = person.name;

    const orgTd = document.createElement("td");
    orgTd.textContent = person.organization;

    const phoneTd = document.createElement("td");
    phoneTd.textContent = person.phone;

    const bodyTd = document.createElement("td");
    const textarea = document.createElement("textarea");
    const lengthTd = document.createElement("td");
    lengthTd.textContent = `${person.messageLength}byte / ${person.messageType}`;
    textarea.value = person.message;
    textarea.addEventListener("input", (e) => {
      recipients[index].message = e.target.value;
      const info = getMessageType(recipients[index].message);
      recipients[index].messageType = info.type;
      recipients[index].messageLength = info.byteLength;
      lengthTd.textContent = `${info.byteLength}byte / ${info.type}`;
      recipients[index].sendStatus = "대기";
      statusTd.textContent = "대기";
      statusTd.className = "";
    });
    bodyTd.appendChild(textarea);

    const statusTd = document.createElement("td");
    statusTd.textContent = person.sendStatus || "대기";
    if (person.sendStatus === "성공") {
      statusTd.className = "status-success";
    } else if (person.sendStatus === "실패") {
      statusTd.className = "status-fail";
    }

    tr.appendChild(nameTd);
    tr.appendChild(orgTd);
    tr.appendChild(phoneTd);
    tr.appendChild(bodyTd);
    tr.appendChild(lengthTd);
    tr.appendChild(statusTd);
    recipientTableBody.appendChild(tr);
  });

  recipientCount.textContent = `현재 수신자: ${recipients.length}명`;
}

function validateAndBuildRecipients() {
  const currentTemplate = templateBody.value.trim();
  const rows = Array.from(recipientInputBody.querySelectorAll("tr"));
  const parsed = [];
  const phoneSet = new Set();

  for (let i = 0; i < rows.length; i += 1) {
    const inputs = rows[i].querySelectorAll("input");
    const name = (inputs[0]?.value || "").trim();
    const organization = (inputs[1]?.value || "").trim();
    const rawPhone = (inputs[2]?.value || "").trim();
    const phone = normalizeKoreanMobileNumber(rawPhone);

    if (!name && !organization && !phone) {
      continue;
    }

    if (!name || !organization || !phone) {
      alert(`${i + 1}번째 행은 이름, 소속, 전화번호를 모두 입력해야 합니다.`);
      return null;
    }

    if (!isValidKoreanMobileNumber(phone)) {
      alert(
        `${i + 1}번째 행의 전화번호 형식이 올바르지 않습니다.\n예: 01012345678, 010-1234-5678`
      );
      return null;
    }

    if (phoneSet.has(phone)) {
      alert(`${i + 1}번째 행 전화번호가 중복됩니다: ${phone}`);
      return null;
    }
    phoneSet.add(phone);

    const message = currentTemplate
      ? applyTemplate(currentTemplate, { name, organization })
      : "";
    const info = getMessageType(message);
    parsed.push({
      name,
      organization,
      phone,
      message,
      messageType: info.type,
      messageLength: info.byteLength,
      sendStatus: "대기",
    });
  }

  if (parsed.length === 0) {
    alert("등록할 수신자 정보를 입력해주세요.");
    return null;
  }

  return parsed;
}

function openPreviewModal() {
  previewList.innerHTML = "";
  const smsCount = recipients.filter((r) => r.messageType === "SMS").length;
  const lmsCount = recipients.filter((r) => r.messageType === "LMS").length;
  const mmsCount = recipients.filter((r) => r.messageType === "MMS").length;
  previewSummary.textContent = `총 ${recipients.length}건 | SMS ${smsCount} / LMS ${lmsCount} / MMS ${mmsCount}`;

  recipients.slice(0, 10).forEach((person) => {
    const item = document.createElement("div");
    item.className = "preview-item";
    item.textContent = `${person.name}/${person.organization} (${person.phone}) - ${person.messageType} ${person.messageLength}byte`;
    previewList.appendChild(item);
  });

  if (recipients.length > 10) {
    const more = document.createElement("div");
    more.className = "preview-item";
    more.textContent = `... 외 ${recipients.length - 10}건`;
    previewList.appendChild(more);
  }

  previewModal.classList.remove("hidden");
}

function closePreviewModal() {
  previewModal.classList.add("hidden");
}

saveTemplateBtn.addEventListener("click", () => {
  const title = templateTitle.value.trim();
  const body = templateBody.value.trim();

  if (!title || !body) {
    alert("템플릿 이름과 내용을 모두 입력해주세요.");
    return;
  }

  const templates = getTemplates();
  const dup = findDuplicateTemplate(templates, title, body);
  if (dup) {
    dup.lastUsedAt = Date.now();
    saveTemplates(templates);
    renderTemplateOptions();
    currentTemplateId = dup.id;
    templateList.value = dup.id;
    showInfoModal("중복된 템플릿입니다.", "중복 템플릿");
    return;
  }

  const id = `tpl_${Date.now()}`;
  templates.push({
    id,
    title,
    body,
    favorite: false,
    lastUsedAt: Date.now(),
  });
  saveTemplates(templates);
  renderTemplateOptions();
  currentTemplateId = id;
  templateList.value = id;
});

templateBody.addEventListener("input", updateTemplateLengthInfo);

templateList.addEventListener("change", () => {
  const selectedId = templateList.value;
  currentTemplateId = selectedId;
  favoriteTemplateBtn.textContent = "☆ 즐겨찾기";
  if (!selectedId) {
    return;
  }

  const templates = getTemplates();
  const selected = templates.find((item) => item.id === selectedId);
  if (!selected) {
    return;
  }

  templateTitle.value = selected.title;
  templateBody.value = selected.body;
  updateTemplateLengthInfo();
  favoriteTemplateBtn.textContent = selected.favorite ? "★ 즐겨찾기" : "☆ 즐겨찾기";

  markTemplateAsUsed(selectedId);
  renderTemplateOptions();
  templateList.value = selectedId;

  recipients = recipients.map((person) => {
    const message = applyTemplate(selected.body, person);
    const info = getMessageType(message);
    return {
      ...person,
      message,
      messageType: info.type,
      messageLength: info.byteLength,
    };
  });
  renderRecipients();
});

updateTemplateBtn.addEventListener("click", () => {
  if (!currentTemplateId) {
    alert("수정할 템플릿을 먼저 선택해주세요.");
    return;
  }

  const title = templateTitle.value.trim();
  const body = templateBody.value.trim();
  if (!title || !body) {
    alert("템플릿 이름과 내용을 모두 입력해주세요.");
    return;
  }

  const templates = getTemplates();
  const target = templates.find((item) => item.id === currentTemplateId);
  if (!target) {
    alert("선택된 템플릿을 찾을 수 없습니다.");
    return;
  }

  const dup = findDuplicateTemplate(templates, title, body, currentTemplateId);
  if (dup) {
    const mergedFavorite = Boolean(dup.favorite) || Boolean(target.favorite);
    dup.favorite = mergedFavorite;
    dup.lastUsedAt = Date.now();
    const nextTemplates = templates.filter((t) => t.id !== currentTemplateId);
    saveTemplates(nextTemplates);
    renderTemplateOptions();
    currentTemplateId = dup.id;
    templateList.value = dup.id;
    templateTitle.value = dup.title;
    templateBody.value = dup.body;
    updateTemplateLengthInfo();
    favoriteTemplateBtn.textContent = dup.favorite ? "★ 즐겨찾기" : "☆ 즐겨찾기";
    showInfoModal("중복된 템플릿입니다.", "중복 템플릿");
    return;
  }

  target.title = title;
  target.body = body;
  target.lastUsedAt = Date.now();
  saveTemplates(templates);
  renderTemplateOptions();
  templateList.value = currentTemplateId;

  recipients = recipients.map((person) => {
    const message = applyTemplate(body, person);
    const info = getMessageType(message);
    return {
      ...person,
      message,
      messageType: info.type,
      messageLength: info.byteLength,
      sendStatus: "대기",
    };
  });
  renderRecipients();
});

deleteTemplateBtn.addEventListener("click", () => {
  if (!currentTemplateId) {
    alert("삭제할 템플릿을 먼저 선택해주세요.");
    return;
  }

  const templates = getTemplates();
  const target = templates.find((item) => item.id === currentTemplateId);
  const title = target?.title || "";
  const ok = window.confirm(`"${title}" 템플릿을 삭제할까요?`);
  if (!ok) {
    return;
  }

  const nextTemplates = templates.filter((item) => item.id !== currentTemplateId);
  saveTemplates(nextTemplates);

  currentTemplateId = "";
  templateList.value = "";
  templateTitle.value = "";
  templateBody.value = "";
  updateTemplateLengthInfo();
  favoriteTemplateBtn.textContent = "☆ 즐겨찾기";
  renderTemplateOptions();
});

favoriteTemplateBtn.addEventListener("click", () => {
  if (!currentTemplateId) {
    alert("먼저 템플릿을 선택해주세요.");
    return;
  }
  const templates = getTemplates();
  const target = templates.find((item) => item.id === currentTemplateId);
  if (!target) {
    return;
  }
  target.favorite = !target.favorite;
  saveTemplates(templates);
  favoriteTemplateBtn.textContent = target.favorite ? "★ 즐겨찾기" : "☆ 즐겨찾기";
  renderTemplateOptions();
  templateList.value = currentTemplateId;
});

parseExcelBtn.addEventListener("click", () => {
  const raw = excelPasteInput.value.trim();
  if (!raw) {
    alert("붙여넣기 내용을 입력해주세요.");
    return;
  }

  recipientInputBody.innerHTML = "";
  const lines = raw.split("\n").map((line) => line.trim()).filter(Boolean);
  lines.forEach((line) => {
    const parts = line.includes("\t") ? line.split("\t") : line.split(",");
    const name = (parts[0] || "").trim();
    const org = (parts[1] || "").trim();
    const phone = (parts[2] || "").trim();
    recipientInputBody.appendChild(createRecipientInputRow(name, org, phone));
  });
});

loadRecipientsBtn.addEventListener("click", () => {
  const parsed = validateAndBuildRecipients();
  if (!parsed) {
    return;
  }
  recipients = parsed;
  renderRecipients();
});

sendAllBtn.addEventListener("click", () => {
  if (recipients.length === 0) {
    alert("발송할 수신자가 없습니다.");
    return;
  }
  openPreviewModal();
});

confirmSendBtn.addEventListener("click", () => {
  const now = new Date().toLocaleString("ko-KR");
  const batchAt = Date.now();
  const templateTitleSnapshot = templateTitle.value.trim();

  const nextRecipients = [];
  const newEntries = [];

  recipients.forEach((person, index) => {
    const success = Math.random() >= 0.1;
    const sendStatus = success ? "성공" : "실패";
    newEntries.push({
      id: `hist_${batchAt}_${index}_${Math.random().toString(36).slice(2, 10)}`,
      at: batchAt,
      atDisplay: now,
      status: sendStatus,
      name: person.name,
      organization: person.organization,
      phone: person.phone,
      templateTitle: templateTitleSnapshot,
      message: person.message,
    });
    nextRecipients.push({ ...person, sendStatus });
  });

  recipients = nextRecipients;
  sendHistoryRecords = [...newEntries, ...sendHistoryRecords];
  persistSendHistory();
  renderSendHistoryList();
  renderRecipients();
  closePreviewModal();
});

cancelPreviewBtn.addEventListener("click", closePreviewModal);

closeInfoModalBtn.addEventListener("click", closeInfoModal);

clearSendHistoryBtn.addEventListener("click", () => {
  sendHistoryRecords = [];
  persistSendHistory();
  renderSendHistoryList();
});

sendHistorySearch.addEventListener("input", () => {
  renderSendHistoryList();
});

addRecipientRowBtn.addEventListener("click", () => {
  recipientInputBody.appendChild(createRecipientInputRow());
});

loadSendHistoryFromStorage();
recipientInputBody.appendChild(createRecipientInputRow());
renderTemplateOptions();
updateTemplateLengthInfo();
renderSendHistoryList();
