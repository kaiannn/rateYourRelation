import { analyzeChat } from "./chat-analysis";
import { loadManifest, loadQuestionnaire, loadSystemModel } from "./data-loader";
import { renderDiagramSvg } from "./diagram-svg";
import { loadJson, saveJson } from "./storage";
import type { Question, Questionnaire, SystemModel } from "./types";

type Tab = "q" | "sd" | "chat";

const ANSWERS_KEY = (id: string) => `answers_${id}`;

export function mountApp(root: HTMLElement): void {
  root.innerHTML = `
    <header class="app-header">
      <h1>关系节律</h1>
      <p>问卷 · 系统动力学叙事 · 本地聊天粗析</p>
      <div class="privacy-note">
        数据默认保存在本机浏览器（localStorage），不经过服务器。聊天分析在本地完成，不用于诊断或治疗。
      </div>
    </header>
    <nav class="tabs" role="tablist" aria-label="主功能">
      <button type="button" role="tab" data-tab="q" class="active" aria-selected="true">问卷</button>
      <button type="button" role="tab" data-tab="sd" aria-selected="false">动力学</button>
      <button type="button" role="tab" data-tab="chat" aria-selected="false">聊天</button>
    </nav>
    <section id="panel-q" class="panel active" role="tabpanel"></section>
    <section id="panel-sd" class="panel" role="tabpanel"></section>
    <section id="panel-chat" class="panel" role="tabpanel"></section>
    <footer class="app-foot">
      扩展方式：在 public/data/questionnaires 与 public/data/system-models 添加 JSON，并更新 public/data/manifest.json。
    </footer>
  `;

  const tabButtons = [...root.querySelectorAll<HTMLButtonElement>("nav.tabs button")];
  const panels = {
    q: root.querySelector<HTMLElement>("#panel-q")!,
    sd: root.querySelector<HTMLElement>("#panel-sd")!,
    chat: root.querySelector<HTMLElement>("#panel-chat")!,
  };

  function setTab(tab: Tab): void {
    tabButtons.forEach((b) => {
      const on = b.dataset.tab === tab;
      b.classList.toggle("active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    });
    (Object.keys(panels) as Tab[]).forEach((k) => {
      panels[k].classList.toggle("active", k === tab);
    });
  }

  tabButtons.forEach((b) => {
    b.addEventListener("click", () => {
      const t = b.dataset.tab as Tab;
      if (t) setTab(t);
    });
  });

  loadManifest()
    .then(async (manifest) => {
      await renderQuestionnairePanel(panels.q, manifest.questionnaires);
      await renderSdPanel(panels.sd, manifest.systemModels);
      renderChatPanel(panels.chat);
    })
    .catch((e) => {
      panels.q.innerHTML = `<div class="card"><p class="empty-hint">加载失败：${escapeHtml(
        String(e),
      )}</p></div>`;
    });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

async function renderQuestionnairePanel(
  el: HTMLElement,
  files: string[],
): Promise<void> {
  const questionnaires: Questionnaire[] = [];
  for (const f of files) {
    questionnaires.push(await loadQuestionnaire(f));
  }

  let selected = questionnaires[0]?.id ?? "";

  function render(): void {
    const q = questionnaires.find((x) => x.id === selected);
    if (!q) {
      el.innerHTML = `<div class="card"><p class="empty-hint">暂无问卷。</p></div>`;
      return;
    }

    const saved = loadJson<{ answers: Record<string, string | number>; savedAt: string }>(
      ANSWERS_KEY(q.id),
    );

    const opts = questionnaires
      .map(
        (x) =>
          `<option value="${escapeHtml(x.id)}" ${x.id === selected ? "selected" : ""}>${escapeHtml(
            x.title,
          )}</option>`,
      )
      .join("");

    const fields = q.questions.map((ques, i) => renderQuestionField(ques, i + 1, saved?.answers)).join("");

    el.innerHTML = `
      <div class="card">
        <h2>问卷</h2>
        <p class="sub">选择一套题目；填写后保存到本机，可随时导出备份。</p>
        <label class="q" for="q-select">问卷集</label>
        <select id="q-select" aria-label="选择问卷">${opts}</select>
        ${fields}
        <div class="actions">
          <button type="button" class="primary" id="q-save">保存到本地</button>
          <button type="button" class="secondary" id="q-export">导出 JSON</button>
        </div>
        <p class="saved-meta" id="q-meta"></p>
      </div>
    `;

    const sel = el.querySelector<HTMLSelectElement>("#q-select")!;
    sel.addEventListener("change", () => {
      selected = sel.value;
      render();
    });

    const meta = el.querySelector<HTMLElement>("#q-meta")!;
    if (saved?.savedAt) {
      meta.textContent = `上次保存：${new Date(saved.savedAt).toLocaleString()}`;
    }

    el.querySelector("#q-save")?.addEventListener("click", () => {
      const answers = collectAnswers(q);
      const payload = { answers, savedAt: new Date().toISOString() };
      saveJson(ANSWERS_KEY(q.id), payload);
      meta.textContent = `已保存：${new Date(payload.savedAt).toLocaleString()}`;
    });

    el.querySelector("#q-export")?.addEventListener("click", () => {
      const answers = collectAnswers(q);
      const payload = { questionnaireId: q.id, answers, exportedAt: new Date().toISOString() };
      downloadJson(`questionnaire-${q.id}.json`, payload);
    });

    bindRangeOutputs(el);
  }

  render();
}

function renderQuestionField(
  q: Question,
  index: number,
  existing?: Record<string, string | number>,
): string {
  const id = `q-${q.id}`;
  const hint = q.hint ? `<p class="field-hint">${escapeHtml(q.hint)}</p>` : "";
  const opt = q.optional ? "（选填）" : "";

  if (q.type === "likert") {
    const s = q.scale ?? { min: 1, max: 5 };
    const min = s.min;
    const max = s.max;
    const ex = existing?.[q.id];
    const val =
      typeof ex === "number" && ex >= min && ex <= max
        ? ex
        : Math.round((min + max) / 2);
    return `
      <label class="q" for="${id}"><span class="num">${index}.</span> ${escapeHtml(q.text)} ${opt}</label>
      ${hint}
      <div class="likert">
        <span>${escapeHtml(s.minLabel ?? String(min))}</span>
        <input type="range" id="${id}" name="${escapeHtml(q.id)}" min="${min}" max="${max}" step="${s.step ?? 1}" value="${val}" />
        <output for="${id}" id="${id}-out">${val}</output>
        <span>${escapeHtml(s.maxLabel ?? String(max))}</span>
      </div>
    `;
  }

  if (q.type === "single_choice") {
    const choices = q.choices ?? [];
    const ex = existing?.[q.id];
    const radios = choices
      .map((c) => {
        const checked = ex === c.value ? "checked" : "";
        return `<label><input type="radio" name="${escapeHtml(q.id)}" value="${escapeHtml(
          c.value,
        )}" ${checked} /> ${escapeHtml(c.label)}</label>`;
      })
      .join("");
    return `
      <div class="q"><span class="num">${index}.</span> ${escapeHtml(q.text)} ${opt}</div>
      ${hint}
      <div class="choice-group">${radios}</div>
    `;
  }

  const ex = existing?.[q.id];
  const textVal = typeof ex === "string" ? ex : "";
  return `
    <label class="q" for="${id}"><span class="num">${index}.</span> ${escapeHtml(q.text)} ${opt}</label>
    ${hint}
    <textarea id="${id}" name="${escapeHtml(q.id)}">${escapeHtml(textVal)}</textarea>
  `;
}

function collectAnswers(q: Questionnaire): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const qu of q.questions) {
    if (qu.type === "likert") {
      const el = document.getElementById(`q-${qu.id}`) as HTMLInputElement | null;
      if (el) out[qu.id] = Number(el.value);
    } else if (qu.type === "single_choice") {
      const el = document.querySelector<HTMLInputElement>(`input[name="${CSS.escape(qu.id)}"]:checked`);
      if (el) out[qu.id] = el.value;
    } else {
      const el = document.getElementById(`q-${qu.id}`) as HTMLTextAreaElement | null;
      if (el) out[qu.id] = el.value.trim();
    }
  }
  return out;
}

/** 绑定 range output */
function bindRangeOutputs(container: HTMLElement): void {
  container.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach((r) => {
    const id = r.id;
    const out = document.getElementById(`${id}-out`);
    if (out) {
      r.addEventListener("input", () => {
        out.textContent = r.value;
      });
    }
  });
}

// Patch: after innerHTML in questionnaire, we need bindRangeOutputs - call it after render in renderQuestionnairePanel
// I'll add bindRangeOutputs(el) at end of render() in renderQuestionnairePanel

async function renderSdPanel(el: HTMLElement, files: string[]): Promise<void> {
  const models: SystemModel[] = [];
  for (const f of files) {
    models.push(await loadSystemModel(f));
  }

  let selected = models[0]?.id ?? "";

  function render(): void {
    const m = models.find((x) => x.id === selected);
    if (!m) {
      el.innerHTML = `<div class="card"><p class="empty-hint">暂无模型。</p></div>`;
      return;
    }

    const opts = models
      .map(
        (x) =>
          `<option value="${escapeHtml(x.id)}" ${x.id === selected ? "selected" : ""}>${escapeHtml(
            x.title,
          )}</option>`,
      )
      .join("");

    const narrative = m.narrative
      .split(/\n\n+/)
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join("");

    const refs = m.references?.length
      ? `<ul class="ref-list">${m.references.map((r) => `<li>${escapeHtml(r)}</li>`).join("")}</ul>`
      : "";

    const loops = m.loops
      .map((loop) => {
        const badge = loop.type === "R" ? "增强 R" : "平衡 B";
        const cls = loop.type === "R" ? "r" : "b";
        const inter = loop.intervention
          ? `<div class="inter"><strong>干预思路：</strong>${escapeHtml(loop.intervention)}</div>`
          : "";
        return `
          <div class="loop-card">
            <header>
              <span class="badge ${cls}">${badge}</span>
              <strong>${escapeHtml(loop.name)}</strong>
            </header>
            <p>${escapeHtml(loop.summary)}</p>
            ${inter}
          </div>`;
      })
      .join("");

    const stocks = m.stocks_note
      ? `<div class="card"><h2>存量直觉</h2><div class="narrative"><p>${escapeHtml(
          m.stocks_note,
        )}</p></div></div>`
      : "";

    const diagram = m.diagram
      ? `<div class="diagram-wrap">${renderDiagramSvg(m.diagram)}</div>`
      : `<p class="empty-hint">此模型未定义示意图。</p>`;

    el.innerHTML = `
      <div class="card">
        <h2>${escapeHtml(m.title)}</h2>
        <p class="sub">${m.subtitle ? escapeHtml(m.subtitle) : ""}</p>
        <label class="q" for="sd-select">模型</label>
        <select id="sd-select" aria-label="选择模型">${opts}</select>
        <div class="narrative" style="margin-top:0.75rem">${narrative}</div>
        ${refs}
      </div>
      ${stocks}
      <div class="card">
        <h2>反馈回路</h2>
        <div class="loop-grid">${loops}</div>
      </div>
      <div class="card">
        <h2>示意图</h2>
        <p class="sub">节点坐标与连线在 JSON 中定义，可在 public/data/system-models 中复制修改。</p>
        ${diagram}
      </div>
    `;

    const sel = el.querySelector<HTMLSelectElement>("#sd-select")!;
    sel.addEventListener("change", () => {
      selected = sel.value;
      render();
    });
  }

  render();
}

function renderChatPanel(el: HTMLElement): void {
  el.innerHTML = `
    <div class="card">
      <h2>聊天记录（本地）</h2>
      <p class="sub">粘贴导出的文本。支持「昵称: 内容」或常见「[日期] 昵称: 内容」行格式。分析仅作启发，不评价关系好坏。</p>
      <textarea class="chat-textarea" id="chat-input" placeholder="粘贴示例：&#10;小明: 今晚吃啥&#10;小红: 都行"></textarea>
      <div class="actions">
        <button type="button" class="primary" id="chat-run">分析</button>
        <button type="button" class="secondary" id="chat-clear">清空</button>
      </div>
      <div id="chat-out"></div>
    </div>
  `;

  const input = el.querySelector<HTMLTextAreaElement>("#chat-input")!;
  const out = el.querySelector<HTMLElement>("#chat-out")!;

  el.querySelector("#chat-run")?.addEventListener("click", () => {
    const r = analyzeChat(input.value);
    out.innerHTML = formatChatResult(r);
  });

  el.querySelector("#chat-clear")?.addEventListener("click", () => {
    input.value = "";
    out.innerHTML = "";
  });
}

function formatChatResult(r: ReturnType<typeof analyzeChat>): string {
  if (r.parsedLines === 0) {
    return `<p class="empty-hint">未能解析到「昵称: 内容」格式的行。请检查换行与冒号，或先在小范围文本上试。</p>`;
  }

  const rows = r.speakers
    .map(
      (s) =>
        `<tr><td>${escapeHtml(s.name)}</td><td>${s.messages}</td><td>${s.avgChars}</td></tr>`,
    )
    .join("");

  const sent = r.sentimentHints
    .map(
      (h) =>
        `<tr><td>${escapeHtml(h.name)}</td><td>${h.positiveHitsPer1k}</td><td>${h.negativeHitsPer1k}</td></tr>`,
    )
    .join("");

  return `
    <p class="saved-meta">${escapeHtml(r.disclaimer)}</p>
    <p><strong>解析条数：</strong>${r.parsedLines}</p>
    <table class="stat-table">
      <thead><tr><th>说话人</th><th>条数</th><th>平均字数</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="saved-meta" style="margin-top:0.75rem">关键词粗估（每千字符命中次数）</p>
    <table class="stat-table">
      <thead><tr><th>说话人</th><th>偏正向</th><th>偏负向</th></tr></thead>
      <tbody>${sent}</tbody>
    </table>
  `;
}

function downloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// Need to fix: collectAnswers runs after render but range inputs need bindRangeOutputs
// I'll add bindRangeOutputs to renderQuestionnairePanel after setting innerHTML
