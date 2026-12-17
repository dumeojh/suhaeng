/* =====================================================================
 * seteuk-ai.js — 학생별 세특(과목별 세부능력 및 특기사항) AI 요청문 만들기 (회차 교사 화면 공용)
 *
 *  · 학생 답안·채점·세특 메모로 'AI에게 보낼 요청문'을 만들어 복사합니다.
 *  · 요청문에는 학생 이름·학번을 넣지 않습니다. (외부 AI에 개인정보를 보내지 않게)
 *  · AI가 써 준 글을 붙여 넣으면 나이스 기준 바이트·글자 수를 세어 줍니다.
 *  · 수파베이스 설정이 따로 필요 없습니다. (서버에 아무것도 저장하지 않음)
 *
 *  사용: SeteukAI.open({
 *          who: '2학년 3반 15번 홍길동',        // 화면에만 보임 (요청문에는 안 들어감)
 *          subject: '미적분Ⅰ',
 *          activity: '활동 설명 (여러 줄)',
 *          facts: '이 학생의 수행 결과 (여러 줄)',
 *          warn: '주의할 점 (선택)',
 *          onNav: step => { ... }               // 이전(-1)/다음(1) 학생 (선택)
 *        })
 * ===================================================================== */
(function () {
    (function () {
        if (document.getElementById('calc-extra-css-seteuk-ai')) return;
        const st = document.createElement('style');
        st.id = 'calc-extra-css-seteuk-ai';
        st.textContent = `#seteuk-modal{position:fixed;inset:0;z-index:95;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:12px}
#seteuk-modal.hidden{display:none}
#seteuk-modal .sk-box{background:#fff;border-radius:16px;box-shadow:0 25px 50px -12px rgba(0,0,0,.35);width:100%;max-width:56rem;max-height:94vh;display:flex;flex-direction:column}
#seteuk-modal textarea{width:100%;box-sizing:border-box;font-size:12px;line-height:1.6;border:1px solid #cbd5e1;border-radius:8px;padding:8px;resize:vertical}
#seteuk-modal .sk-btn{padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;border:1px solid #cbd5e1;background:#fff;color:#334155;cursor:pointer}
#seteuk-modal .sk-btn:hover{background:#f1f5f9}
#seteuk-modal .sk-pri{background:#4f46e5;border-color:#4f46e5;color:#fff}
#seteuk-modal .sk-pri:hover{background:#4338ca}
#seteuk-modal .sk-ok{color:#047857}#seteuk-modal .sk-bad{color:#dc2626}
#seteuk-modal details>summary{cursor:pointer}
.bg-violet-600{background-color:#7c3aed}.hover\\:bg-violet-700:hover{background-color:#6d28d9}`;
        (document.head || document.documentElement).appendChild(st);
    })();

    const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

    // ===== 나이스 바이트 계산 =====
    // 한글·한자·특수문자(·, Ⅰ, ² 등) 모두 3바이트로 셈 (넉넉하게), 영문·숫자·공백·기본 기호 1바이트.
    // 줄바꿈은 안내 자료마다 1·2바이트로 다르게 나와 있어 넉넉하게 2바이트로 셈.
    function neisBytes(text) {
        let b = 0;
        for (const ch of String(text ?? '').replace(/\r\n/g, '\n')) {
            const c = ch.codePointAt(0);
            b += ch === '\n' ? 2 : c < 0x80 ? 1 : 3;
        }
        return b;
    }
    const charCount = text => [...String(text ?? '').replace(/\r\n/g, '\n')].length;

    // 분량 선택 (이 브라우저에 기억)
    const LEN_KEY = 'calc_seteuk_len';
    const LENGTHS = {
        neis: {
            label: '나이스 입력 한도 1,500바이트 이내 (한글 약 450~490자)', maxBytes: 1500,
            rule: '나이스 입력 한도인 1,500바이트를 넘지 않게 작성 (한글 1자=3바이트, 영문·숫자·공백=1바이트로 계산하며, 한글 기준 약 450~490자). 1,350바이트 이상이 되도록 한도를 충분히 활용.'
        },
        '600-700': {
            label: '600~700자 (나이스 한도 1,500바이트를 넘음 — 나중에 줄여야 함)', minChars: 600, maxChars: 700,
            rule: '공백 포함 600~700자 분량으로 작성.'
        },
        short: {
            label: '1,000바이트 이내 (한글 약 300~330자, 다른 활동과 합칠 때)', maxBytes: 1000,
            rule: '1,000바이트 이내로 작성 (한글 1자=3바이트, 영문·숫자·공백=1바이트, 한글 기준 약 300~330자). 같은 과목의 다른 활동 기록과 합쳐 쓸 예정임.'
        }
    };
    let lenMode = 'neis';
    try { const v = localStorage.getItem(LEN_KEY); if (LENGTHS[v]) lenMode = v; } catch (e) { }

    // ===== 요청문 =====
    function buildPrompt(o) {
        const L = LENGTHS[lenMode];
        return [
            `당신은 고등학교 수학 교사입니다. 아래 [수행평가 결과]만을 근거로, 학교생활기록부 '과목별 세부능력 및 특기사항'(세특)의 ${o.subject} 과목 기록을 작성해 주세요.`,
            '',
            '[분량]',
            `- ${L.rule}`,
            '- 줄바꿈 없이 한 문단으로 작성.',
            '',
            '[학교생활기록부(나이스) 기재 원칙 — 반드시 지킬 것]',
            '1. 교사가 수업과 수행평가에서 직접 관찰·평가한 사실만 기재함. 아래 자료에 없는 활동, 결과, 독서, 진로 희망, 성격 등은 지어내지 않음.',
            "2. 주어('학생은', 이름 등) 없이 쓰고, 문장은 '~함', '~임', '~음', '~보임'처럼 명사형으로 끝맺음.",
            '3. 무엇을(탐구 주제·자료) → 어떻게(사용한 수학 개념과 방법) → 어떤 수준으로(정확성, 논리성, 해석의 깊이) 했는지와 그 과정에서 드러난 역량·태도를 구체적 근거와 함께 서술함.',
            '4. 수학 용어는 교육과정 용어로 정확히 씀 (다항함수, 도함수, 증가·감소, 극대·극소, 최댓값·최솟값, 순간변화율, 추세선, 결정계수 등).',
            '5. 기재하지 않는 것: 학생 이름, 특정 대학명·기관명(자료 출처 기관 포함)·상호명·인명, 교외 수상·자격증·논문·도서 출간·특허, 부모의 사회·경제적 지위, 사교육 관련 내용. 자료 출처는 "공공 통계 자료", "기상 관측 자료"처럼 일반화함.',
            "6. 점수·등급·석차·정답 개수 같은 평가 결과 숫자는 쓰지 않음. 영문과 특수문자는 되도록 쓰지 않음 (예: R²는 '결정계수').",
            "7. '탁월함', '매우 뛰어남' 같은 수식어를 반복하기보다 구체적 행동으로 장점을 드러냄. 부족한 부분은 '~하는 과정에서 ~을 보완하며 ~함'처럼 성장과 노력 중심으로 완곡하게 씀.",
            '8. 자료에 근거가 부족한 부분은 억지로 채우지 말고 쓸 수 있는 내용만으로 분량을 맞춤.',
            '',
            '[수행평가 개요]',
            o.activity,
            '',
            '[수행평가 결과]',
            o.facts,
            '',
            '[출력]',
            '세특 문단만 출력하세요. 제목, 설명, 글자 수 표시는 붙이지 마세요.'
        ].join('\n');
    }

    // ===== 창 =====
    let cur = null;   // 지금 열린 학생의 opts
    function ensureModal() {
        let el = document.getElementById('seteuk-modal');
        if (el) return el;
        el = document.createElement('div');
        el.id = 'seteuk-modal';
        el.className = 'hidden';
        el.innerHTML = `
      <div class="sk-box">
        <div class="border-b flex flex-wrap items-center gap-2" style="padding:12px 20px">
          <h3 class="font-bold text-slate-800"><i class="fa-solid fa-wand-magic-sparkles text-indigo-600 mr-1"></i>세특 AI 요청문 <span data-who class="text-sm font-normal text-slate-500"></span></h3>
          <span style="flex:1"></span>
          <button type="button" data-nav="-1" class="sk-btn" title="이전 학생"><i class="fa-solid fa-chevron-left"></i></button>
          <button type="button" data-nav="1" class="sk-btn" title="다음 학생"><i class="fa-solid fa-chevron-right"></i></button>
          <button type="button" data-close class="sk-btn" title="닫기"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="space-y-3 text-xs" style="overflow-y:auto;padding:16px 20px">
          <div class="p-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-900 leading-relaxed">
            <b>① 분량 고르기 → ② [요청문 복사] → ③ AI에 붙여 넣기 → ④ 받은 글을 아래 칸에 붙여 넣어 바이트 확인</b><br>
            요청문에는 학생 이름·학번이 들어가지 않습니다. 다만 학생이 답안에 직접 쓴 내용은 그대로 들어가니 개인정보가 없는지 한 번 보세요.
            AI가 쓴 글은 <b>초안</b>입니다. 사실과 다른 내용이 없는지 확인하고 선생님의 관찰을 더해 고친 뒤 나이스에 입력하세요.
          </div>
          <label class="flex flex-wrap items-center gap-2"><span class="font-bold text-slate-700">분량</span>
            <select data-len class="p-1.5 border rounded text-xs bg-white font-semibold">
              ${Object.entries(LENGTHS).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('')}</select></label>
          <p data-warn class="hidden p-2 rounded border border-red-200 bg-red-50 text-red-700 font-semibold"></p>
          <div>
            <div class="flex items-center justify-between mb-1">
              <span class="font-bold text-slate-700">AI에게 보낼 요청문 <span class="font-normal text-slate-400">(필요하면 고쳐서 복사해도 됩니다)</span></span>
              <button type="button" data-copy class="sk-btn sk-pri"><i class="fa-regular fa-copy mr-1"></i>요청문 복사</button>
            </div>
            <textarea data-prompt rows="14"></textarea>
            <p data-copy-msg class="mt-1 font-bold sk-ok"></p>
          </div>
          <div>
            <div class="flex flex-wrap items-center justify-between gap-2 mb-1">
              <span class="font-bold text-slate-700">AI가 써 준 세특 붙여 넣기 → 나이스 바이트 확인 <span class="font-normal text-slate-400">(이 화면에만 남고 저장되지 않음)</span></span>
              <span data-count class="font-bold"></span>
            </div>
            <textarea data-result rows="7" placeholder="AI가 써 준 글을 여기에 붙여 넣으세요."></textarea>
            <div class="flex justify-end gap-2 mt-1">
              <button type="button" data-tomemo class="sk-btn" title="채점 칸의 '세특 메모'에 넣습니다. [저장]을 눌러야 저장됩니다.">세특 메모 칸에 넣기</button>
              <button type="button" data-copyres class="sk-btn"><i class="fa-regular fa-copy mr-1"></i>세특 복사</button>
            </div>
          </div>
          <details class="p-3 rounded-lg border border-slate-200 bg-slate-50">
            <summary class="font-bold text-slate-700">나이스 세특 기재 기준 요약</summary>
            <ul style="list-style:disc;padding-left:1.2rem;margin-top:6px" class="space-y-1 text-slate-600 leading-relaxed">
              <li><b>입력 한도는 바이트 기준</b>: 과목별 세특은 과목당 <b>500자(1,500바이트)</b>. 한글 1자=3바이트, 영문·숫자·공백=1바이트라서 한글 위주 글은 실제로 약 450~490자까지 들어갑니다. (줄바꿈은 1~2바이트로 계산되므로 줄바꿈 없이 쓰는 것이 안전)</li>
              <li>공통과목은 1·2학기를 합쳐 500자입니다. 미적분Ⅰ처럼 학기 단위 과목은 학기마다 따로 입력합니다.</li>
              <li>교사가 수업·평가에서 <b>직접 관찰한 사실</b>을 근거로, 학생의 참여·노력·성취 수준과 특성을 구체적으로 씁니다.</li>
              <li>주어 없이 '~함', '~임'처럼 명사형으로 끝맺는 것이 관례입니다.</li>
              <li>기재 불가: 특정 대학명·기관명·상호명·강사명, 교외 수상, 자격증, 논문·도서 출간, 특허, 부모의 사회·경제적 지위, 사교육 유발 내용.</li>
              <li>정확한 최신 기준은 교육부 <a href="https://star.moe.go.kr/web/contents/m21100.do" target="_blank" rel="noopener" style="color:#4f46e5;text-decoration:underline">학교생활기록부 기재요령</a>과 학교 학업성적관리규정을 따르세요.</li>
            </ul>
          </details>
        </div>
      </div>`;
        document.body.appendChild(el);
        const $ = s => el.querySelector(s);
        el.addEventListener('click', e => { if (e.target === el || e.target.closest('[data-close]')) close(); });
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && !el.classList.contains('hidden')) { e.stopPropagation(); close(); } }, true);
        el.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => {
            if (cur && cur.onNav) cur.onNav(Number(b.dataset.nav));
        }));
        $('[data-len]').addEventListener('change', e => {
            lenMode = LENGTHS[e.target.value] ? e.target.value : 'neis';
            try { localStorage.setItem(LEN_KEY, lenMode); } catch (err) { }
            if (cur) $('[data-prompt]').value = buildPrompt(cur);
            updateCount();
        });
        $('[data-copy]').addEventListener('click', async () => {
            const ok = await copyText($('[data-prompt]'));
            const m = $('[data-copy-msg]');
            m.className = 'mt-1 font-bold ' + (ok ? 'sk-ok' : 'sk-bad');
            m.innerText = ok ? '복사했습니다. AI 채팅 창에 붙여 넣으세요 (Ctrl+V).' : '자동 복사가 막혔습니다. 요청문 칸을 눌러 Ctrl+A, Ctrl+C로 복사하세요.';
        });
        $('[data-result]').addEventListener('input', updateCount);
        $('[data-copyres]').addEventListener('click', async () => {
            const ok = await copyText($('[data-result]'));
            if (!ok) alert('자동 복사가 막혔습니다. 칸을 눌러 Ctrl+A, Ctrl+C로 복사하세요.');
        });
        $('[data-tomemo]').addEventListener('click', () => {
            const txt = $('[data-result]').value.trim();
            if (!txt) { alert('먼저 AI가 써 준 글을 붙여 넣으세요.'); return; }
            if (!cur || !cur.toMemo) return;
            if (cur.toMemo(txt)) alert("세특 메모 칸에 넣었습니다.\n학생 상세 화면의 채점 칸에서 [저장]을 눌러야 저장됩니다.");
        });
        return el;
    }

    async function copyText(ta) {
        const text = ta.value;
        try { await navigator.clipboard.writeText(text); return true; } catch (e) { }
        try { ta.focus(); ta.select(); return document.execCommand('copy'); } catch (e) { return false; }
    }

    function updateCount() {
        const el = ensureModal(), txt = el.querySelector('[data-result]').value.trim(), out = el.querySelector('[data-count]');
        if (!txt) { out.innerText = ''; return; }
        const b = neisBytes(txt), n = charCount(txt), L = LENGTHS[lenMode];
        const neisOver = b > 1500;
        let state = '';
        if (L.maxBytes) state = b > L.maxBytes ? ` · ${(b - L.maxBytes).toLocaleString()}바이트 초과` : ' · 한도 이내';
        else if (L.minChars) state = n < L.minChars ? ` · ${L.minChars - n}자 부족` : n > L.maxChars ? ` · ${n - L.maxChars}자 많음` : ' · 분량 맞음';
        const bad = (L.maxBytes && b > L.maxBytes) || (L.minChars && (n < L.minChars || n > L.maxChars));
        out.className = 'font-bold ' + (bad ? 'sk-bad' : 'sk-ok');
        out.innerText = `${n.toLocaleString()}자 · ${b.toLocaleString()}바이트${state}` + (neisOver && !L.maxBytes ? ' (나이스 1,500바이트 초과)' : '') +
            (/\n/.test(txt) ? ' · 줄바꿈 있음' : '');
    }

    // opts는 맨 위 설명 참고
    function open(opts) {
        cur = opts;
        const el = ensureModal();
        el.querySelector('[data-who]').innerText = opts.who ? `— ${opts.who}` : '';
        el.querySelector('[data-len]').value = lenMode;
        el.querySelector('[data-prompt]').value = buildPrompt(opts);
        el.querySelector('[data-copy-msg]').innerText = '';
        el.querySelector('[data-result]').value = '';
        el.querySelector('[data-tomemo]').style.display = opts.toMemo ? '' : 'none';
        el.querySelectorAll('[data-nav]').forEach(b => b.style.display = opts.onNav ? '' : 'none');
        const w = el.querySelector('[data-warn]');
        w.innerText = opts.warn || '';
        w.classList.toggle('hidden', !opts.warn);
        updateCount();
        el.classList.remove('hidden');
    }
    function close() { ensureModal().classList.add('hidden'); }
    const isOpen = () => { const el = document.getElementById('seteuk-modal'); return !!el && !el.classList.contains('hidden'); };

    window.SeteukAI = { open, close, isOpen, neisBytes, buildPrompt };
})();
