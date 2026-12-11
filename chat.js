// После развёртывания укажите полный адрес Worker с окончанием /api/chat.
const CHAT_ENDPOINTS = ["http://127.0.0.1:8001", "https://kira-chat-gateway-5b8bb2fb.pages.dev"].includes(location.origin)
  ? ["/api/chat"]
  : [
    "https://kira-chat-gateway-5b8bb2fb.pages.dev/api/chat",
    "https://article-chat.kira-study-5b8bb2fb.workers.dev/api/chat",
  ];
const KIRA_VIDEO = "./kira.mp4";
const messages = document.querySelector("#messages");
const question = document.querySelector("#question");
const form = document.querySelector("#chat-form");
const status = document.querySelector("#status");
const submit = form.querySelector('button[type="submit"]');
const skipGreeting = document.querySelector("#skip-greeting");
const viewport = window.visualViewport;
if (viewport) {
  const placeComposer = () => {
    const offset = viewport.scale === 1 ? Math.max(0, innerHeight - viewport.height - viewport.offsetTop) : 0;
    form.style.setProperty("--keyboard-offset", `${offset}px`);
  };
  viewport.addEventListener("resize", placeComposer);
  viewport.addEventListener("scroll", placeComposer);
  placeComposer();
}
const video = document.querySelector("#kira-video");
const speakingVideo = document.querySelector("#kira-speaking");
const greetingAudio = document.querySelector("#kira-call");
const caption = document.querySelector("#kira-caption");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

document.querySelector("#mode").textContent = "Чат по статье";
addMessage("assistant", "Привет, это я, Кира!");
if (KIRA_VIDEO) showAnimation(KIRA_VIDEO);
let showingAnswer = false;
speakingVideo.addEventListener("playing", () => {
  if (showingAnswer && !reducedMotion.matches) speakingVideo.classList.add("is-speaking");
});
for (const event of ["pause", "error", "waiting"]) {
  speakingVideo.addEventListener(event, () => speakingVideo.classList.remove("is-speaking"));
}

function showAnimation(source) {
  const character = video.closest(".character");
  video.addEventListener("playing", () => character.classList.add("is-playing"));
  for (const event of ["pause", "error", "emptied"]) {
    video.addEventListener(event, () => character.classList.remove("is-playing"));
  }
  video.muted = true;
  reducedMotion.addEventListener?.("change", updatePlayback);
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
  caption.hidden = true;
  caption.textContent = "";
  addMessage("user", message);
  question.value = "";
  submit.disabled = true;
  const greeting = /^(?:hi|hey|hello|хай|хей|привет)\s+(?:mark|марк)(?:\s+(2|два|two))?[,.!?…\s]*$/iu.exec(message.replace(/[,–—-]/gu, " "));
  if (greeting) {
    playGreeting(greeting[1] ? "./kira-call-2.mp3" : "./kira-call.mp3");
    return;
  }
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

function playGreeting(source) {
  greetingAudio.src = source;
  status.textContent = "";
  showingAnswer = true;
  skipGreeting.hidden = false;
  const finish = (error) => {
    greetingAudio.onended = null;
    greetingAudio.onerror = null;
    skipGreeting.onclick = null;
    skipGreeting.hidden = true;
    showingAnswer = false;
    speakingVideo.classList.remove("is-speaking");
    speakingVideo.pause();
    if (speakingVideo.readyState > 0) speakingVideo.currentTime = 0;
    submit.disabled = false;
    if (error) status.textContent = "Не удалось воспроизвести звук.";
  };
  greetingAudio.onended = () => finish(false);
  greetingAudio.onerror = () => finish(true);
  skipGreeting.onclick = () => {
    greetingAudio.pause();
    greetingAudio.currentTime = 0;
    finish(false);
    question.focus();
  };
  greetingAudio.play().catch(() => finish(true));
  if (!reducedMotion.matches) speakingVideo.play().catch(() => {});
}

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
  caption.hidden = false;
  caption.classList.add("typing");

  const letters = typeof Intl.Segmenter === "function"
    ? Array.from(new Intl.Segmenter("ru").segment(answer), ({ segment }) => segment)
    : Array.from(answer);
  const duration = Math.min(12000, letters.length * 40);
  showingAnswer = true;
  speakingVideo.play().catch(() => {});
  try {
    await new Promise((resolve) => {
      let start;
      function reveal(now) {
        start ??= now;
        const progress = reducedMotion.matches ? 1 : Math.min(1, (now - start) / duration);
        const count = Math.max(1, Math.floor(letters.length * progress));
        caption.textContent = letters.slice(0, count).join("");
        caption.scrollTop = caption.scrollHeight;
        if (progress === 1) resolve();
        else requestAnimationFrame(reveal);
      }
      requestAnimationFrame(reveal);
    });
    caption.classList.remove("typing");
    if (!reducedMotion.matches) {
      const readingTime = Math.min(6500, Math.max(3000, letters.length * 12));
      await new Promise((resolve) => setTimeout(resolve, readingTime));
    }
    await moveCaptionToChat(answer);
  } finally {
    showingAnswer = false;
    speakingVideo.classList.remove("is-speaking");
    speakingVideo.pause();
    if (speakingVideo.readyState > 0) speakingVideo.currentTime = 0;
    caption.classList.remove("typing");
  }
}

async function moveCaptionToChat(answer) {
  const start = caption.getBoundingClientRect();
  const message = addMessage("assistant", answer);
  let end = message.getBoundingClientRect();
  const visible = (box) => box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < innerHeight;
  if (visible(start) && innerWidth <= 720 && end.bottom > form.getBoundingClientRect().top) {
    message.scrollIntoView({ block: "center", behavior: "instant" });
    end = message.getBoundingClientRect();
  }
  if (reducedMotion.matches || !visible(start) || !visible(end) || typeof caption.animate !== "function") {
    caption.hidden = true;
    return;
  }

  const floating = caption.cloneNode(true);
  floating.removeAttribute("id");
  floating.classList.add("caption-in-transit");
  Object.assign(floating.style, {
    left: `${start.left}px`, top: `${start.top}px`,
    width: `${start.width}px`, height: `${start.height}px`,
  });
  document.body.append(floating);
  floating.scrollTop = caption.scrollTop;
  caption.hidden = true;
  message.style.opacity = "0";
  try {
    const motion = floating.animate([
      { transform: "none", opacity: 1 },
      { transform: `translate(${end.left - start.left}px, ${end.top - start.top}px) scale(${end.width / start.width}, ${end.height / start.height})`, opacity: .8 },
    ], { duration: 380, easing: "ease-in-out" });
    await motion.finished;
  } finally {
    floating.remove();
    message.style.removeProperty("opacity");
  }
}

async function getAnswer(message) {
  for (const endpoint of CHAT_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    let response, data;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
        signal: controller.signal,
      });
      data = await response.json();
    } catch {
      continue;
    } finally {
      clearTimeout(timer);
    }
    if (response.ok && typeof data?.answer === "string" && data.answer.trim()) return data.answer;
    if (typeof data?.error === "string") throw new Error(data.error);
  }
  throw new Error("Не удалось связаться с Кирой. Попробуйте отправить вопрос ещё раз.");
}
