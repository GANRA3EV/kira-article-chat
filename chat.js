// После развёртывания укажите полный адрес Worker с окончанием /api/chat.
const CHAT_ENDPOINT = location.origin === "http://127.0.0.1:8001"
  ? "/api/chat"
  : "https://article-chat.kira-study-5b8bb2fb.workers.dev/api/chat";
const KIRA_VIDEO = "./kira.mp4";
const messages = document.querySelector("#messages");
const question = document.querySelector("#question");
const form = document.querySelector("#chat-form");
const status = document.querySelector("#status");
const submit = form.querySelector("button");
const video = document.querySelector("#kira-video");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

document.querySelector("#mode").textContent = CHAT_ENDPOINT ? "Чат по статье" : "Предпросмотр";
addMessage("assistant", "Привет, это я, Кира!");
if (KIRA_VIDEO) showAnimation(KIRA_VIDEO);

function showAnimation(source) {
  const character = video.closest(".character");
  video.addEventListener("playing", () => character.classList.add("is-playing"));
  for (const event of ["pause", "error", "emptied"]) {
    video.addEventListener(event, () => character.classList.remove("is-playing"));
  }
  video.muted = true;
  reducedMotion.addEventListener("change", updatePlayback);
  video.src = source;
  updatePlayback();
  document.addEventListener("pointerdown", updatePlayback, { once: true, passive: true });
}

function updatePlayback() {
  if (reducedMotion.matches) {
    video.pause();
    return;
  }
  video.play().catch(() => {});
}

for (const button of document.querySelectorAll(".suggestions button")) {
  button.addEventListener("click", () => {
    question.value = button.textContent.trim();
    question.focus();
  });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = question.value.trim();
  if (!message || submit.disabled) return;
  addMessage("user", message);
  question.value = "";
  if (!CHAT_ENDPOINT) {
    status.textContent = "Предпросмотр: ответы по статье ещё не подключены.";
    question.focus();
    return;
  }
  submit.disabled = true;
  status.textContent = "Готовлю ответ…";
  try {
    const answer = await getAnswer(message);
    status.textContent = "";
    await animateAnswer(answer);
  } catch (error) {
    status.textContent = error.message;
    if (!question.value) question.value = message;
    return;
  } finally {
    submit.disabled = false;
    question.focus();
  }
  status.textContent = "";
});

function addMessage(role, content) {
  const bubble = document.createElement("p");
  bubble.className = "message " + role;
  bubble.setAttribute("aria-label", role === "user" ? "Вы" : "Кира");
  bubble.append(content);
  messages.append(bubble);
  messages.scrollTop = messages.scrollHeight;
  return bubble;
}

async function animateAnswer(answer) {
  if (reducedMotion.matches) {
    addMessage("assistant", answer);
    return;
  }

  const spokenText = document.createElement("span");
  spokenText.className = "sr-only";
  spokenText.textContent = answer;
  const visibleText = document.createElement("span");
  visibleText.setAttribute("aria-hidden", "true");
  const content = document.createDocumentFragment();
  content.append(spokenText, visibleText);
  const bubble = addMessage("assistant", content);
  bubble.classList.add("typing");

  const letters = typeof Intl.Segmenter === "function"
    ? Array.from(new Intl.Segmenter("ru").segment(answer), ({ segment }) => segment)
    : Array.from(answer);
  const duration = Math.min(12000, letters.length * 40);
  try {
    await new Promise((resolve) => {
      let start;
      function reveal(now) {
        start ??= now;
        const progress = reducedMotion.matches ? 1 : Math.min(1, (now - start) / duration);
        const count = Math.max(1, Math.floor(letters.length * progress));
        visibleText.textContent = letters.slice(0, count).join("");
        messages.scrollTop = messages.scrollHeight;
        if (progress === 1) resolve();
        else requestAnimationFrame(reveal);
      }
      requestAnimationFrame(reveal);
    });
  } finally {
    bubble.classList.remove("typing");
  }
}

async function getAnswer(message) {
  let response;
  try {
    response = await fetch(CHAT_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message }),
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new Error("Связь с сервером прервалась. Попробуйте ещё раз.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok || typeof data.answer !== "string" || !data.answer.trim()) {
    throw new Error(data.error || "Ответ от сервера не получен. Попробуйте ещё раз.");
  }
  return data.answer;
}
