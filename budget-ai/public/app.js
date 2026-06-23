const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

const state = {
  recognition: null,
  listening: false,
  lastAnswer: "",
};

const elements = {
  form: document.querySelector("#chatForm"),
  question: document.querySelector("#question"),
  folder: document.querySelector("#folder"),
  mode: document.querySelector("#mode"),
  provider: document.querySelector("#provider"),
  conversation: document.querySelector("#conversation"),
  micButton: document.querySelector("#micButton"),
  micIcon: document.querySelector("#micIcon"),
  speakButton: document.querySelector("#speakButton"),
  helperText: document.querySelector("#helperText"),
  voiceSupport: document.querySelector("#voiceSupport"),
};

function setHelper(message) {
  elements.helperText.textContent = message;
}

function setVoiceSupport(supported) {
  elements.voiceSupport.classList.toggle("ready", supported);
  elements.voiceSupport.classList.toggle("unsupported", !supported);
  elements.voiceSupport.textContent = supported ? "รองรับเสียง" : "ไม่รองรับเสียง";
  elements.micButton.disabled = !supported;
}

function addMessage(role, text, isError = false) {
  const item = document.createElement("article");
  item.className = `message ${role}${isError ? " error" : ""}`;

  const label = document.createElement("div");
  label.className = "message-label";
  label.textContent = role === "user" ? "คุณ" : "AI";

  const paragraph = document.createElement("p");
  paragraph.textContent = text;

  item.append(label, paragraph);
  elements.conversation.append(item);
  elements.conversation.scrollTop = elements.conversation.scrollHeight;
}

function stopSpeaking() {
  if (window.speechSynthesis?.speaking) {
    window.speechSynthesis.cancel();
  }
}

function speak(text) {
  if (!("speechSynthesis" in window)) {
    setHelper("เบราว์เซอร์นี้ยังไม่รองรับการอ่านออกเสียง");
    return;
  }

  stopSpeaking();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "th-TH";
  utterance.rate = 0.95;
  utterance.pitch = 1;
  utterance.onstart = () => setHelper("กำลังอ่านคำตอบ...");
  utterance.onend = () => setHelper("พร้อมใช้งาน");
  utterance.onerror = () => setHelper("อ่านออกเสียงไม่สำเร็จ");
  window.speechSynthesis.speak(utterance);
}

function setupSpeechRecognition() {
  if (!SpeechRecognition) {
    setVoiceSupport(false);
    setHelper("ใช้ถามด้วยเสียงได้บน Chrome หรือ Edge รุ่นใหม่เป็นหลัก");
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = "th-TH";
  recognition.continuous = false;
  recognition.interimResults = true;

  recognition.onstart = () => {
    state.listening = true;
    elements.micButton.classList.add("active");
    elements.micIcon.textContent = "■";
    setHelper("กำลังฟัง...");
  };

  recognition.onresult = (event) => {
    let transcript = "";
    for (let index = 0; index < event.results.length; index += 1) {
      transcript += event.results[index][0].transcript;
    }
    elements.question.value = transcript.trim();
  };

  recognition.onerror = (event) => {
    const message =
      event.error === "not-allowed"
        ? "ต้องอนุญาตใช้ไมโครโฟนก่อนถามด้วยเสียง"
        : "รับเสียงไม่สำเร็จ ลองพูดใหม่อีกครั้ง";
    setHelper(message);
  };

  recognition.onend = () => {
    state.listening = false;
    elements.micButton.classList.remove("active");
    elements.micIcon.textContent = "🎙";
    if (elements.question.value.trim()) {
      setHelper("ได้ข้อความจากเสียงแล้ว กดส่งเพื่อถาม");
    } else {
      setHelper("พร้อมใช้งาน");
    }
  };

  state.recognition = recognition;
  setVoiceSupport(true);
}

async function sendQuestion(question) {
  addMessage("user", question);
  setHelper("กำลังถาม Budget AI...");
  elements.form.querySelector(".send-button").disabled = true;

  try {
    const response = await fetch("/api/budget-ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        question,
        folder: elements.folder.value,
        mode: elements.mode.value,
        provider: elements.provider.value,
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data?.error || "ส่งคำถามไม่สำเร็จ");
    }

    state.lastAnswer = data.answer || "ไม่พบคำตอบ";
    addMessage("assistant", state.lastAnswer);
    speak(state.lastAnswer);
    elements.question.value = "";
  } catch (error) {
    addMessage("assistant", error.message || "เกิดข้อผิดพลาด", true);
    setHelper("เกิดข้อผิดพลาดระหว่างถามคำถาม");
  } finally {
    elements.form.querySelector(".send-button").disabled = false;
    if (!window.speechSynthesis?.speaking) {
      setHelper("พร้อมใช้งาน");
    }
  }
}

elements.micButton.addEventListener("click", () => {
  if (!state.recognition) return;

  if (state.listening) {
    state.recognition.stop();
    return;
  }

  stopSpeaking();
  try {
    state.recognition.start();
  } catch {
    setHelper("ยังเริ่มรับเสียงไม่ได้ ลองกดไมค์อีกครั้ง");
  }
});

elements.speakButton.addEventListener("click", () => {
  if (window.speechSynthesis?.speaking) {
    stopSpeaking();
    setHelper("หยุดอ่านคำตอบแล้ว");
    return;
  }

  if (!state.lastAnswer) {
    setHelper("ยังไม่มีคำตอบให้อ่าน");
    return;
  }

  speak(state.lastAnswer);
});

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  const question = elements.question.value.trim();
  if (!question) {
    setHelper("กรุณาพิมพ์หรือพูดคำถามก่อน");
    return;
  }
  sendQuestion(question);
});

setupSpeechRecognition();
