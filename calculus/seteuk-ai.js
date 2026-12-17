/* =====================================================================
 * seteuk-ai.js — 학생별 세특(과목별 세부능력 및 특기사항) AI 요청문 만들기 (회차 교사 화면 공용)
 *
 *  · 학생 답안·채점·세특 메모로 'AI에게 보낼 요청문'을 만들어 복사합니다.
 *  · 요청문 맨 앞에 학번을 적고, AI도 답 첫 줄에 학번을 쓰게 함 → 다른 학생 글과 바뀌지 않게
 *    (이름은 넣지 않음)
 *  · AI가 써 준 글을 붙여 넣으면 나이스 기준 바이트·글자 수를 세고, [저장]하면 수파베이스에 보관
 *  · 저장하려면 수파베이스에서 add_seteuk.sql을 먼저 한 번 실행해야 합니다.
 *    (실행 전에는 이 브라우저에만 임시 저장)
 *
 *  사용: SeteukAI.open({
 *          who: '2학년 3반 15번 홍길동',        // 화면에만 보임 (요청문에는 안 들어감)
 *          hakbun: '20315',                       // 요청문 맨 앞 · AI 답 첫 줄
 *          sb, examId, studentKey,                // 저장용
 *          subject: '미적분Ⅰ',
 *          exam: 1, data: { ... },               // 회차 번호와 학생 자료 → 아래 TEMPLATES[회차]가 글로 만듦
 *          (또는 activity: '활동 설명', facts: '수행 결과' 를 글로 직접 넘겨도 됨)
 *          warn: '주의할 점 (선택)',
 *          onNav: step => { ... }               // 이전(-1)/다음(1) 학생 (선택)
 *        })
 * ===================================================================== */

/* ★★★ 기본 설정 — 자주 바꾸는 값은 여기서 고치세요 ★★★ */
window.SETEUK_SETTINGS = Object.assign({
    bytes: 700,        // 세특 분량 기본값 (바이트). 나이스 과목별 세특 최대 한도는 1500
    presets: [300, 400, 500, 600, 700, 800, 900, 1000, 1500],   // 분량 칸 옆 빠른 선택 버튼
    fillRate: 0.9      // 이 비율 이상은 채우도록 요청 (0.9 → 700바이트면 630바이트 이상)
}, window.SETEUK_SETTINGS || {});

(function () {
    (function () {
        if (document.getElementById('calc-extra-css-seteuk-ai')) return;
        const st = document.createElement('style');
        st.id = 'calc-extra-css-seteuk-ai';
        st.textContent = `#seteuk-modal{position:fixed;inset:0;z-index:95;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:12px}
#seteuk-modal.hidden,#seteuk-class-modal.hidden{display:none !important}
#seteuk-modal .sk-btn,#seteuk-class-modal .sk-btn{transition:transform .08s,background-color .15s,box-shadow .15s}
#seteuk-modal .sk-btn:active,#seteuk-class-modal .sk-btn:active{transform:scale(.93);box-shadow:inset 0 2px 5px rgba(0,0,0,.25)}
#seteuk-modal .sk-btn:disabled,#seteuk-class-modal .sk-btn:disabled{opacity:.6;cursor:wait}
#seteuk-modal .sk-btn.sk-done,#seteuk-class-modal .sk-btn.sk-done{background:#059669 !important;border-color:#059669 !important;color:#fff !important}
#seteuk-modal .sk-btn.sk-fail,#seteuk-class-modal .sk-btn.sk-fail{background:#dc2626 !important;border-color:#dc2626 !important;color:#fff !important}
#seteuk-modal .sk-btn.sk-busy,#seteuk-class-modal .sk-btn.sk-busy{background:#f59e0b !important;border-color:#f59e0b !important;color:#fff !important}
#seteuk-modal .sk-box{background:#fff;border-radius:16px;box-shadow:0 25px 50px -12px rgba(0,0,0,.35);width:100%;max-width:56rem;max-height:94vh;display:flex;flex-direction:column}
#seteuk-modal textarea{width:100%;box-sizing:border-box;font-size:12px;line-height:1.6;border:1px solid #cbd5e1;border-radius:8px;padding:8px;resize:vertical}
#seteuk-modal .sk-btn{padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;border:1px solid #cbd5e1;background:#fff;color:#334155;cursor:pointer}
#seteuk-modal .sk-btn:hover{background:#f1f5f9}
#seteuk-modal .sk-pri{background:#4f46e5;border-color:#4f46e5;color:#fff}
#seteuk-modal .sk-pri:hover{background:#4338ca}
#seteuk-modal .sk-ok{color:#047857}#seteuk-modal .sk-bad{color:#dc2626}
#seteuk-class-modal .sk-btn{padding:6px 12px;border-radius:8px;font-size:12px;font-weight:700;border:1px solid #cbd5e1;background:#fff;color:#334155;cursor:pointer}
#seteuk-class-modal .sk-btn:hover{background:#f1f5f9}
#seteuk-class-modal .sk-pri{background:#4f46e5;border-color:#4f46e5;color:#fff}
#seteuk-class-modal .sk-pri:hover{background:#4338ca}
#seteuk-class-modal .sk-ok{color:#047857}#seteuk-class-modal .sk-bad{color:#dc2626}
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

    // ===== 분량 (바이트) =====
    // 기본값은 맨 위 SETEUK_SETTINGS.bytes. 화면의 [분량] 칸에서 바꾸면 이 브라우저에 기억됨 ([기본값] 버튼으로 되돌림)
    const LEN_KEY = 'calc_seteuk_bytes';
    const NEIS_MAX = 1500;
    const defaultBytes = () => clampBytes(window.SETEUK_SETTINGS.bytes);
    function clampBytes(v) { const n = Math.round(Number(v)); return !(n > 0) ? 700 : Math.max(100, Math.min(n, NEIS_MAX)); }   // 100~1500
    let targetBytes = defaultBytes();
    try { const v = localStorage.getItem(LEN_KEY); if (v) targetBytes = clampBytes(v); } catch (e) { }
    // 한글 위주 글의 대략적인 글자 수 범위 (공백 포함)
    const charRange = b => [Math.floor(b / 3.33 / 10) * 10, Math.round(b / 3.05 / 10) * 10];
    function lengthRule() {
        const b = targetBytes, [lo, hi] = charRange(b), min = Math.round(b * (Number(window.SETEUK_SETTINGS.fillRate) || 0.9) / 10) * 10;
        return `${b.toLocaleString()}바이트를 넘지 않게 작성 (한글 1자=3바이트, 영문·숫자·공백=1바이트로 계산하며, 한글 기준 약 ${lo}~${hi}자). ${min.toLocaleString()}바이트 이상이 되도록 분량을 충분히 활용.`;
    }

    // ===== 회차별 요청문 문구 =====
    // ★ 요청문의 활동 설명·항목 이름을 고칠 때는 여기만 고치면 됩니다. (index.html은 학생 자료만 넘겨 줌)
    // 새 회차를 붙일 때는 TEMPLATES[회차 번호]를 하나 더 만드세요.
    const TEMPLATES = {
        1: {
            activity: [
                '- 주제: 실세계 데이터 기반 다항함수 모델링',
                '- 1단계: 스스로 탐구 주제를 정하고 실제 데이터(7개 이상)를 수집해 독립변수·종속변수의 의미와 단위를 정하고 표로 정리함.',
                '- 2단계: 3차·4차 다항함수 추세선을 그려 결정계수로 비교해 하나를 고르고, 도함수 f′(x)의 부호표(증감표)를 완성함. 이를 근거로 극대·극소의 존재와 위치를 판단하고 그 근거를 서술하며, 정의역에서 최댓값·최솟값을 갖는 x를 구함.',
                '- 3단계: 증가·감소가 바뀌는 구간별 변화 양상을 실제 현상과 연결해 해석하고, 현재 시점의 순간변화율 f′(x)를 구해 그 의미를 해석하고 앞으로의 변화를 예측함.'
            ].join('\n'),
            facts(d) {
                const v = s => String(s ?? '').trim() || '(작성하지 않음)';
                const ox = ok => ok ? '정확함' : '오류 있음';
                const r = x => x == null ? '-' : Number(x).toFixed(3);
                const L = [];
                L.push('(1단계) 주제·자료');
                L.push(`- 탐구 주제: ${v(d.topic)}`);
                L.push(`- 데이터 출처: ${v(d.source)}  ※ 세특에는 기관명을 쓰지 말고 일반화할 것`);
                L.push(`- 독립변수 x: ${v(d.varX)} / 종속변수 y: ${v(d.varY)}`);
                L.push(`- 수집한 데이터: ${d.nPoints}개` + (d.nPoints ? ` (x ${d.xFrom} ~ ${d.xTo})` : ''));
                L.push('', '(2단계) 추세선과 증감 해석');
                if (d.trend) {
                    L.push(`- 선택한 추세선: ${d.trend.degree}차 다항함수 ${d.trend.formula}`);
                    L.push(`- 결정계수 비교: 3차 ${r(d.trend.r2_3)}, 4차 ${r(d.trend.r2_4)} → ${d.trend.degree}차를 선택`);
                } else L.push('- 추세선을 작도하지 않음');
                if (d.auto) {
                    L.push(`- 2-1 도함수 부호표(증감표): ${ox(d.auto.sign)}`);
                    L.push(`- 2-2 극대·극소 판단: ${ox(d.auto.ext)} (학생 답: ${d.extExist}, 극대 ${d.maxXs}, 극소 ${d.minXs})`);
                    L.push(`- 2-3 최댓값을 갖는 x: ${ox(d.auto.max)} / 최솟값을 갖는 x: ${ox(d.auto.min)}`);
                }
                L.push(`- 극대·극소 판단 근거(학생 서술): ${v(d.extReason)}`);
                L.push('', '(3단계) 변화율 해석과 예측');
                L.push(`- 3-1 구간별 변화 양상과 실제 현상(학생 서술): ${v(d.interval)}`);
                L.push(`- 3-2 현재 시점: ${v(d.currX)} / 현재 순간변화율: ${v(d.currDfx)}`);
                L.push(`- 3-2 순간변화율 해석과 전망(학생 서술): ${v(d.essay)}`);
                const sc = (d.scores || []).filter(x => x.score != null).map(x => `${x.label} ${x.score}/${x.max}`);
                L.push('', '(교사 평가) — 가장 중요한 근거. 점수 숫자는 문장에 쓰지 말고 수준 판단에만 참고');
                L.push(`- 영역별 점수: ${sc.length ? sc.join(', ') : '아직 채점하지 않음'} (만점 ${d.total}점)`);
                if (d.memo) L.push(`- 교사 관찰·세특 메모: ${d.memo}`);      // 비어 있으면 줄을 넣지 않음
                if (d.feedback) L.push(`- 학생에게 준 피드백: ${d.feedback}`);
                return L.join('\n');
            }
        }
    };

    // ===== 요청문 =====
    function buildPrompt(o) {
        const T = TEMPLATES[o.exam] || {};
        const activity = o.activity || T.activity || '(활동 설명 없음 — seteuk-ai.js의 TEMPLATES에 이 회차를 추가하세요)';
        const facts = o.facts || (T.facts && o.data ? T.facts(o.data) : '(학생 자료 없음)');
        return [
            `[학번 ${o.hakbun || '?'}]`,
            '',
            `당신은 고등학교 수학 교사입니다. 아래 [수행평가 결과]만을 근거로, 학교생활기록부 '과목별 세부능력 및 특기사항'(세특)의 ${o.subject} 과목 기록을 작성해 주세요.`,
            '',
            '[분량]',
            `- ${lengthRule()}`,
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
            '9. 학생이 작성한 내용에 모순이 있으면 올바르게 수정하여 작성함.',
            '',
            '[수행평가 개요]',
            activity,
            '',
            '[수행평가 결과]',
            facts,
            '',
            '[출력]',
            `첫 줄에 [학번 ${o.hakbun || '?'}]를 그대로 쓰고, 다음 줄부터 세특 문단만 출력하세요. 그 밖의 제목, 설명, 글자 수 표시는 붙이지 마세요.`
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
            <b>① 분량 확인 → ② [요청문 복사] → ③ AI에 붙여 넣기 → ④ 받은 글을 아래 칸에 붙여 넣고 바이트 확인 → ⑤ [저장]</b><br>
            요청문 맨 앞과 AI 답의 첫 줄에 <b>학번</b>이 들어가며, 다른 학생의 학번이 적힌 글은 저장되지 않습니다. 이름은 넣지 않습니다. 다만 학생이 답안에 직접 쓴 내용은 그대로 들어가니 개인정보가 없는지 한 번 보세요.
            AI가 쓴 글은 <b>초안</b>입니다. 사실과 다른 내용이 없는지 확인하고 선생님의 관찰을 더해 고친 뒤 나이스에 입력하세요.
          </div>
          <div class="flex flex-wrap items-center gap-2"><span class="font-bold text-slate-700">분량</span>
            <input data-len type="number" min="100" max="1500" step="10" class="p-1.5 border rounded text-xs bg-white font-bold" style="width:6rem;text-align:right"> 바이트 이내
            <span data-len-hint class="text-slate-500"></span></div>
          <div class="flex flex-wrap items-center gap-1.5"><span class="text-slate-500">빠른 선택</span>
            ${(window.SETEUK_SETTINGS.presets || []).map(v => `<button type="button" data-len-pick="${Number(v)}" class="sk-btn" style="padding:4px 8px">${Number(v).toLocaleString()}</button>`).join('')}
            <button type="button" data-len-reset class="sk-btn">기본값</button>
            <span class="text-slate-400">(나이스 최대 1,500바이트 · 바꾼 값은 이 브라우저에 기억)</span></div>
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
              <span class="font-bold text-slate-700">AI가 써 준 세특 붙여 넣기 → 바이트 확인 → 저장 <span data-saved class="font-normal text-slate-400"></span></span>
              <span data-count class="font-bold"></span>
            </div>
            <textarea data-result rows="7" placeholder="AI가 써 준 글을 여기에 붙여 넣으세요."></textarea>
            <div class="flex flex-wrap items-center gap-2 mt-1">
              <button type="button" data-save class="sk-btn sk-pri"><i class="fa-solid fa-floppy-disk mr-1"></i>저장</button>
              <button type="button" data-tomemo class="sk-btn" title="채점 칸의 '세특 메모'에 넣습니다. [저장]을 눌러야 저장됩니다.">세특 메모 칸에 넣기</button>
              <span style="flex:1"></span>
              <button type="button" data-nav="-1" class="sk-btn" title="이전 학생 세특으로">◀ 이전 학생</button>
              <button type="button" data-copyres class="sk-btn" title="첫 줄 학번은 빼고 세특 문단만 복사합니다 (나이스 붙여 넣기용)"><i class="fa-regular fa-copy mr-1"></i>세특 복사 (학번 빼고)</button>
              <button type="button" data-copynext class="sk-btn" title="세특을 복사하고 바로 다음 학생으로 넘어갑니다">복사 + 다음 ▶</button>
              <button type="button" data-nav="1" class="sk-btn" title="다음 학생 세특으로">다음 학생 ▶</button>
            </div>
          </div>
          <details class="p-3 rounded-lg border border-slate-200 bg-slate-50">
            <summary class="font-bold text-slate-700">나이스 세특 기재 기준 요약</summary>
            <ul style="list-style:disc;padding-left:1.2rem;margin-top:6px" class="space-y-1 text-slate-600 leading-relaxed">
              <li>이 화면의 분량 기본값은 seteuk-ai.js 맨 위 <b>SETEUK_SETTINGS.bytes</b>에서 정합니다. 바이트는 첫 줄 학번을 빼고 셉니다.</li>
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
        el.querySelectorAll('[data-nav]').forEach(b => b.addEventListener('click', () => {
            if (cur && cur.onNav && leaveOk()) cur.onNav(Number(b.dataset.nav));
        }));
        $('[data-save]').addEventListener('click', e => save(e.currentTarget));
        const setBytes = (v, remember) => {
            targetBytes = clampBytes(v);
            try { remember ? localStorage.setItem(LEN_KEY, String(targetBytes)) : localStorage.removeItem(LEN_KEY); } catch (err) { }
            showBytes();
            if (cur) $('[data-prompt]').value = buildPrompt(cur);
            updateCount();
            if (classOpen()) renderClass();
        };
        $('[data-len]').addEventListener('change', e => setBytes(e.target.value, true));
        $('[data-len-reset]').addEventListener('click', () => setBytes(defaultBytes(), false));
        el.querySelectorAll('[data-len-pick]').forEach(b => b.addEventListener('click', () => {
            const v = Number(b.dataset.lenPick);
            setBytes(v, v !== defaultBytes());
        }));
        $('[data-copy]').addEventListener('click', async e => {
            const btn = e.currentTarget;
            const ok = await copyText($('[data-prompt]'));
            flash(btn, ok ? 'done' : 'fail', ok ? '복사됨' : '복사 실패');
            const m = $('[data-copy-msg]');
            m.className = 'mt-1 font-bold ' + (ok ? 'sk-ok' : 'sk-bad');
            m.innerText = ok ? '복사했습니다. AI 채팅 창에 붙여 넣으세요 (Ctrl+V).' : '자동 복사가 막혔습니다. 요청문 칸을 눌러 Ctrl+A, Ctrl+C로 복사하세요.';
        });
        $('[data-result]').addEventListener('input', updateCount);
        $('[data-copyres]').addEventListener('click', async e => {
            const btn = e.currentTarget;
            if (!splitHakbun($('[data-result]').value).body) { flash(btn, 'fail', '복사할 글이 없음'); return; }
            const ok = await copyText(null, splitHakbun($('[data-result]').value).body);
            flash(btn, ok ? 'done' : 'fail', ok ? '복사됨' : '복사 실패');
            if (!ok) alert('자동 복사가 막혔습니다. 칸을 눌러 Ctrl+A, Ctrl+C로 복사하세요.');
        });
        $('[data-copynext]').addEventListener('click', async e => {
            const btn = e.currentTarget, body = splitHakbun($('[data-result]').value).body;
            if (!body) { flash(btn, 'fail', '복사할 글이 없음'); return; }
            if (!(await copyText(null, body))) { flash(btn, 'fail', '복사 실패'); return; }
            flash(btn, 'done', '복사됨');
            if (cur && cur.onNav && leaveOk()) cur.onNav(1);
        });
        $('[data-tomemo]').addEventListener('click', () => {
            const sp = splitHakbun($('[data-result]').value), txt = sp.body;
            if (!txt) { alert('먼저 AI가 써 준 글을 붙여 넣으세요.'); return; }
            if (sp.hakbun && cur && sp.hakbun !== String(cur.hakbun)) { alert(wrongHakbun(sp.hakbun)); return; }
            if (!cur || !cur.toMemo) return;
            if (cur.toMemo(txt)) flash($('[data-tomemo]'), 'done', '메모 칸에 넣음'), alert("세특 메모 칸에 넣었습니다.\n학생 상세 화면의 채점 칸에서 [저장]을 눌러야 저장됩니다.");
        });
        return el;
    }

    // 버튼에 결과를 잠깐 크게 보여 줌 (눌렀는지 잘 보이게)
    //  state: 'busy'(처리 중, 계속 유지) / 'done'(✓, 1.5초) / 'fail'(✕, 2초) / null(원래대로)
    function flash(btn, state, text) {
        if (!btn) return;
        if (btn.dataset.skOrig === undefined) btn.dataset.skOrig = btn.innerHTML;
        clearTimeout(btn._skT);
        btn.classList.remove('sk-done', 'sk-fail', 'sk-busy');
        if (!state) { btn.innerHTML = btn.dataset.skOrig; delete btn.dataset.skOrig; return; }
        btn.classList.add('sk-' + state);
        btn.innerHTML = (state === 'done' ? '✓ ' : state === 'fail' ? '✕ ' : '⏳ ') + esc(text);
        if (state !== 'busy') btn._skT = setTimeout(() => flash(btn, null), state === 'done' ? 1500 : 2000);
    }

    async function copyText(ta, given) {
        const text = ta ? ta.value : given;
        try { await navigator.clipboard.writeText(text); return true; } catch (e) { }
        try {
            if (ta) { ta.focus(); ta.select(); return document.execCommand('copy'); }
            const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
            const ok = document.execCommand('copy'); t.remove(); return ok;
        } catch (e) { return false; }
    }

    // ===== 학번 (첫 줄) =====
    // '[학번 20315]' / '학번: 20315' 같은 첫 줄을 떼어 냄
    function splitHakbun(text) {
        const t = String(text ?? '').replace(/\r\n/g, '\n').trim();
        const m = t.match(/^\[?\s*학번\s*[:：]?\s*(\d+)\s*\]?[ \t]*(?:\n|$)/);
        return m ? { hakbun: m[1], body: t.slice(m[0].length).trim() } : { hakbun: null, body: t };
    }
    const withHakbun = (hb, body) => body ? `[학번 ${hb}]\n${body}` : '';
    const wrongHakbun = hb => `붙여 넣은 글의 학번(${hb})이 지금 학생의 학번(${cur.hakbun})과 다릅니다.\n다른 학생의 세특일 수 있어 처리하지 않았습니다. 학생을 확인하세요.`;

    // ===== 저장 (수파베이스 calc_seteuk 표, 없으면 이 브라우저) =====
    const TABLE = 'calc_seteuk';
    const localKey = o => `calc_seteuk_${o.examId}_${o.studentKey}`;
    const tableMissing = e => !!e && (e.code === '42P01' || e.code === 'PGRST205' || e.code === 'PGRST204' || /calc_seteuk|does not exist|schema cache/i.test(String(e.message || '')));
    let savedText = '', loadSeq = 0;

    function setSaved(t, bad) {
        const m = ensureModal().querySelector('[data-saved]');
        m.className = 'font-normal ' + (bad ? 'sk-bad font-bold' : 'text-slate-400');
        m.innerText = t || '';
    }
    const fmtAt = at => { try { return new Date(at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; } };

    async function loadSaved(o) {
        const seq = ++loadSeq, el = ensureModal(), ta = el.querySelector('[data-result]');
        // 불러오는 동안은 입력을 막음 (붙여 넣은 글이 불러온 글에 덮이거나 다른 학생 칸에 들어가지 않게)
        savedText = ''; ta.value = ''; ta.readOnly = true; ta.placeholder = '저장된 세특을 불러오는 중...'; setSaved('(불러오는 중...)'); updateCount();
        const done = () => { if (seq === loadSeq) { ta.readOnly = false; ta.placeholder = 'AI가 써 준 글을 여기에 붙여 넣으세요.'; } };
        try { await loadSavedInner(o, seq, ta); } finally { done(); }
    }
    async function loadSavedInner(o, seq, ta) {
        if (!o.studentKey) { setSaved(''); return; }
        let row = null, note = '';
        if (o.sb) {
            let data = null, error = null;
            try {
                ({ data, error } = await o.sb.from(TABLE).select('body, hakbun, updated_at, updated_by')
                    .eq('exam_id', o.examId).eq('student_key', o.studentKey).maybeSingle());
            } catch (e) { error = { message: String(e && e.message || e) }; }
            if (seq !== loadSeq) return;   // 그사이 다른 학생으로 넘어감
            if (!error) row = data;
            else if (tableMissing(error)) note = ' · 수파베이스에서 add_seteuk.sql을 실행하면 서버에 저장됩니다';
            else { setSaved('저장된 세특을 불러오지 못했습니다 (지금 저장하면 서버의 글을 덮어씁니다): ' + error.message, true); return; }
        }
        if (!row) { try { row = JSON.parse(localStorage.getItem(localKey(o)) || 'null'); if (row) note = ' · 이 브라우저에만 저장됨' + note; } catch (e) { } }
        if (seq !== loadSeq) return;
        if (row && row.body) {
            if (row.hakbun && String(row.hakbun) !== String(o.hakbun)) note += ` · ⚠ 저장할 때 학번 ${row.hakbun}`;
            ta.value = savedText = withHakbun(o.hakbun, row.body);
            setSaved(`(저장됨 ${fmtAt(row.updated_at)}${row.updated_by ? ' · ' + String(row.updated_by).split('@')[0] : ''}${note})`);
        } else setSaved(`(아직 저장한 세특 없음${note})`);
        updateCount();
    }

    let saving = false;
    async function save(btnArg) {
        if (!cur || saving) return;
        const me = cur;   // 저장하는 동안 다른 학생으로 넘어가도 이 학생에게만 저장·표시
        const el = ensureModal(), ta = el.querySelector('[data-result]'), btn = btnArg || el.querySelector('[data-save]');
        if (ta.readOnly) { flash(btn, 'fail', '불러오는 중'); return; }
        const sp = splitHakbun(ta.value);
        if (sp.hakbun && sp.hakbun !== String(cur.hakbun)) { alert(wrongHakbun(sp.hakbun)); return; }
        if (!sp.body && !savedText) { alert('저장할 세특이 없습니다. AI가 써 준 글을 붙여 넣으세요.'); return; }
        if (!sp.body && !confirm('칸이 비어 있습니다. 저장한 세특을 지울까요?')) return;
        const row = { exam_id: me.examId, student_key: me.studentKey, hakbun: String(me.hakbun), body: sp.body, updated_at: new Date().toISOString(), updated_by: '' };
        btn.disabled = true; saving = true;
        el.querySelectorAll('[data-nav]').forEach(b => b.disabled = true);
        flash(btn, 'busy', '저장 중...');
        let ok = false;
        try {
            let where = '';
            if (me.sb) {
                const { data: ses } = await me.sb.auth.getSession();
                row.updated_by = (ses && ses.session && ses.session.user.email) || '';
                const { error } = sp.body
                    ? await me.sb.from(TABLE).upsert(row, { onConflict: 'exam_id,student_key' })
                    : await me.sb.from(TABLE).delete().eq('exam_id', me.examId).eq('student_key', me.studentKey);
                if (!error) { try { localStorage.removeItem(localKey(me)); } catch (e) { } }
                else if (tableMissing(error)) where = 'local';
                else { setSaved('저장 실패: ' + error.message, true); return; }
            } else where = 'local';
            if (where === 'local') {
                try { sp.body ? localStorage.setItem(localKey(me), JSON.stringify(row)) : localStorage.removeItem(localKey(me)); }
                catch (e) { setSaved('저장 실패: 이 브라우저에 저장할 수 없습니다.', true); return; }
            }
            ok = true;
            if (cur !== me) return;   // 그사이 다른 학생 창으로 바뀜 → 화면은 건드리지 않음
            ta.value = savedText = withHakbun(me.hakbun, sp.body);
            setSaved(sp.body ? `(저장됨 ${fmtAt(row.updated_at)}${where === 'local' ? ' · 이 브라우저에만 저장됨 — 수파베이스에서 add_seteuk.sql을 실행하세요' : ''})` : '(지웠습니다)', where === 'local');
            updateCount();
            if (me.onSaved) me.onSaved(sp.body);
        } catch (e) {
            if (cur === me) setSaved('저장 실패: ' + (e && e.message || e), true);
        } finally {
            btn.disabled = false; saving = false;
            el.querySelectorAll('[data-nav]').forEach(b => b.disabled = false);
            if (ok && classOpen()) refreshClass();
            flash(btn, ok ? 'done' : 'fail', ok ? (sp.body ? '저장됨' : '지움') : '저장 실패');
        }
    }

    // 저장하지 않은 세특이 있으면 확인
    function leaveOk() {
        const el = document.getElementById('seteuk-modal');
        if (!el || el.classList.contains('hidden')) return true;
        if (saving) { alert('저장 중입니다. 잠시 뒤 다시 누르세요.'); return false; }
        const now = splitHakbun(el.querySelector('[data-result]').value).body, was = splitHakbun(savedText).body;
        if (now === was) return true;
        return confirm('저장하지 않은 세특이 있습니다. 저장하지 않고 넘어갈까요?');
    }

    function updateCount() {
        const el = ensureModal(), sp = splitHakbun(el.querySelector('[data-result]').value), txt = sp.body, out = el.querySelector('[data-count]');
        if (!txt) { out.innerText = ''; return; }
        if (sp.hakbun && cur && sp.hakbun !== String(cur.hakbun)) { out.className = 'font-bold sk-bad'; out.innerText = `⚠ 학번이 다름 (글: ${sp.hakbun} / 지금 학생: ${cur.hakbun})`; return; }
        const b = neisBytes(txt), n = charCount(txt), bad = b > targetBytes;
        out.className = 'font-bold ' + (bad ? 'sk-bad' : 'sk-ok');
        out.innerText = `${n.toLocaleString()}자 · ${b.toLocaleString()}바이트` +
            (bad ? ` · ${(b - targetBytes).toLocaleString()}바이트 초과` : ' · 한도 이내') + ` (기준 ${targetBytes.toLocaleString()}바이트, 학번 줄 제외)` +
            (/\n/.test(txt) ? ' · 줄바꿈 있음' : '');
    }
    function showBytes() {
        const el = ensureModal(), [lo, hi] = charRange(targetBytes);
        el.querySelector('[data-len]').value = targetBytes;
        el.querySelectorAll('[data-len-pick]').forEach(b => b.classList.toggle('sk-pri', Number(b.dataset.lenPick) === targetBytes));
        el.querySelector('[data-len-hint]').innerText = `(한글 약 ${lo}~${hi}자)` + (targetBytes !== defaultBytes() ? ` · 기본값 ${defaultBytes().toLocaleString()}` : '');
    }

    // opts는 맨 위 설명 참고
    function open(opts) {
        cur = opts;
        const el = ensureModal();
        el.querySelector('[data-who]').innerText = (opts.hakbun ? `— 학번 ${opts.hakbun}` : '') + (opts.who ? ` · ${opts.who}` : '');
        showBytes();
        el.querySelector('[data-prompt]').value = buildPrompt(opts);
        el.querySelector('[data-copy-msg]').innerText = '';
        el.querySelector('[data-tomemo]').style.display = opts.toMemo ? '' : 'none';
        el.querySelectorAll('[data-nav], [data-copynext]').forEach(b => b.style.display = opts.onNav ? '' : 'none');
        const w = el.querySelector('[data-warn]');
        w.innerText = opts.warn || '';
        w.classList.toggle('hidden', !opts.warn);
        el.classList.remove('hidden');
        loadSaved(opts);
    }
    function close() { if (leaveOk()) { loadSeq++; ensureModal().classList.add('hidden'); } }
    // 다음 학생 자료를 받는 동안: 지금 창을 '빈 상태'로 막아 둠 (앞 학생 칸에 붙여 넣는 실수 방지)
    function hold(who) {
        const el = document.getElementById('seteuk-modal');
        if (!el || el.classList.contains('hidden')) return;
        cur = null; loadSeq++; savedText = '';
        const ta = el.querySelector('[data-result]');
        ta.value = ''; ta.readOnly = true; ta.placeholder = '다음 학생 자료를 불러오는 중...';
        el.querySelector('[data-prompt]').value = '다음 학생 자료를 불러오는 중...';
        el.querySelector('[data-who]').innerText = who ? `— ${who} (불러오는 중)` : '(불러오는 중)';
        setSaved(''); updateCount();
    }
    const isOpen = () => { const el = document.getElementById('seteuk-modal'); return !!el && !el.classList.contains('hidden'); };

    // ===================================================================
    // 반 전체 세특 관리 (반별 작성 현황 · 열기 · 반 전체 복사 · CSV)
    //  SeteukAI.openClass({ sb, examId, subject, students: [{ key, hakbun, cls, num, name, who }],
    //                       classes: [반...], pickClass: 반(선택), onOpen: (key, keysInOrder) => {...} })
    // ===================================================================
    let cctx = null, cRows = {}, cClass = null, cFilter = 'all', cLocalOnly = false;
    const classOpen = () => { const el = document.getElementById('seteuk-class-modal'); return !!el && !el.classList.contains('hidden'); };
    const limitBytes = () => targetBytes;

    function ensureClassModal() {
        let el = document.getElementById('seteuk-class-modal');
        if (el) return el;
        el = document.createElement('div');
        el.id = 'seteuk-class-modal';
        el.className = 'hidden';
        el.style.cssText = 'position:fixed;inset:0;z-index:94;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:12px';
        el.innerHTML = `
      <div style="background:#fff;border-radius:16px;box-shadow:0 25px 50px -12px rgba(0,0,0,.35);width:100%;max-width:64rem;max-height:94vh;display:flex;flex-direction:column">
        <div class="border-b flex flex-wrap items-center gap-2" style="padding:12px 20px">
          <h3 class="font-bold text-slate-800"><i class="fa-solid fa-table-list text-indigo-600 mr-1"></i>세특 반별 관리 <span data-c-title class="text-sm font-normal text-slate-500"></span></h3>
          <span style="flex:1"></span>
          <button type="button" data-c-reload class="sk-btn" title="새로고침"><i class="fa-solid fa-rotate"></i> 새로고침</button>
          <button type="button" data-c-close class="sk-btn" title="닫기"><i class="fa-solid fa-xmark"></i> 닫기</button>
        </div>
        <div class="space-y-3 text-xs" style="overflow-y:auto;padding:16px 20px">
          <div data-c-tabs class="flex flex-wrap items-center gap-1.5"></div>
          <div class="flex flex-wrap items-center gap-2">
            <span data-c-sum class="font-bold text-slate-700"></span>
            <span style="flex:1"></span>
            <select data-c-filter class="p-1.5 border rounded text-xs bg-white font-semibold">
              <option value="all">모든 학생</option><option value="todo">미작성만</option><option value="done">작성함만</option><option value="over">분량 초과만</option></select>
            <button type="button" data-c-copy class="sk-btn" title="이 반에서 저장한 세특을 학번 순서대로 한꺼번에 복사"><i class="fa-regular fa-copy mr-1"></i>이 반 세특 전체 복사</button>
            <button type="button" data-c-txt="one" class="sk-btn" title="이 반 학생을 학번 순서로 '학번 이름' 줄과 세특을 담은 텍스트 파일(.txt)로 내려받기"><i class="fa-regular fa-file-lines mr-1"></i>이 반 텍스트(.txt)</button>
            <button type="button" data-c-txt="all" class="sk-btn" title="보이는 모든 반을 학번 순서로 한 텍스트 파일에"><i class="fa-regular fa-file-lines mr-1"></i>모든 반 텍스트(.txt)</button>
            <button type="button" data-c-csv class="sk-btn sk-pri"><i class="fa-solid fa-file-excel mr-1"></i>이 반 CSV 내려받기</button>
          </div>
          <p data-c-msg class="font-bold"></p>
          <div style="overflow-x:auto;border:1px solid #e2e8f0;border-radius:8px">
            <table class="w-full text-left" style="border-collapse:collapse">
              <thead><tr style="background:#f1f5f9" class="text-slate-600">
                <th style="padding:6px 8px">번호</th><th style="padding:6px 8px">학번</th><th style="padding:6px 8px">이름</th>
                <th style="padding:6px 8px">세특</th><th style="padding:6px 8px">분량</th><th style="padding:6px 8px">저장</th><th style="padding:6px 8px"></th></tr></thead>
              <tbody data-c-body></tbody></table></div>
          <p class="text-slate-500">[열기]를 누르면 그 학생의 세특 AI 창이 열리고, 창의 ◀ ▶는 이 반 순서대로 움직입니다. 저장하면 이 표에 바로 반영됩니다.</p>
        </div>
      </div>`;
        document.body.appendChild(el);
        el.addEventListener('click', e => {
            if (e.target === el || e.target.closest('[data-c-close]')) return closeClass();
            const rl = e.target.closest('[data-c-reload]');
            if (rl) { flash(rl, 'busy', '불러오는 중...'); return refreshClass().then(() => flash(rl, 'done', '새로고침됨')); }
            const tab = e.target.closest('[data-c-cls]');
            if (tab) { cClass = Number(tab.dataset.cCls); return renderClass(); }
            const op = e.target.closest('[data-c-open]');
            if (op && cctx.onOpen) { flash(op, 'busy', '여는 중...'); setTimeout(() => flash(op, null), 1200); return cctx.onOpen(op.dataset.cOpen, classStudents().map(s => s.key)); }
            const cp = e.target.closest('[data-c-copy]');
            if (cp) return copyClass(cp);
            const tx = e.target.closest('[data-c-txt]');
            if (tx) { const n = txtDownload(tx.dataset.cTxt === 'all'); return n ? flash(tx, 'done', `${n}명 내려받음`) : flash(tx, 'fail', '학생 없음'); }
            const cv = e.target.closest('[data-c-csv]');
            if (cv) return csvClass() ? flash(cv, 'done', '내려받음') : flash(cv, 'fail', '학생 없음');
        });
        el.querySelector('[data-c-filter]').addEventListener('change', e => { cFilter = e.target.value; renderClass(); });
        return el;
    }

    const classStudents = () => (cctx.students || []).filter(s => Number(s.cls) === cClass)
        .sort((a, b) => Number(a.num) - Number(b.num));
    function rowOf(s) {
        const r = cRows[s.key];
        if (!r || !r.body) return null;
        const b = neisBytes(r.body);
        return { ...r, bytes: b, chars: charCount(r.body), over: b > limitBytes(), mismatch: !!(r.hakbun && String(r.hakbun) !== String(s.hakbun)) };
    }

    async function refreshClass() {
        if (!cctx) return;
        const el = ensureClassModal(), msgEl = el.querySelector('[data-c-msg]');
        msgEl.className = 'font-bold text-slate-400'; msgEl.innerText = '불러오는 중...';
        const next = {};
        cLocalOnly = false;
        if (cctx.sb) {
            const { data, error } = await cctx.sb.from(TABLE).select('student_key, hakbun, body, updated_at, updated_by').eq('exam_id', cctx.examId);
            if (!error) (data || []).forEach(r => next[r.student_key] = r);
            else if (tableMissing(error)) cLocalOnly = true;
            else { msgEl.className = 'font-bold sk-bad'; msgEl.innerText = '세특을 불러오지 못했습니다: ' + error.message; return; }
        } else cLocalOnly = true;
        // 서버에 없으면 이 브라우저에 임시 저장된 것
        (cctx.students || []).forEach(s => {
            if (next[s.key]) return;
            try { const r = JSON.parse(localStorage.getItem(localKey({ examId: cctx.examId, studentKey: s.key })) || 'null'); if (r && r.body) next[s.key] = { ...r, local: true }; } catch (e) { }
        });
        cRows = next;
        msgEl.className = 'font-bold sk-bad';
        msgEl.innerText = cLocalOnly ? '수파베이스에서 add_seteuk.sql을 아직 실행하지 않아, 이 브라우저에 저장한 세특만 보입니다.' : '';
        renderClass();
    }

    function renderClass() {
        const el = ensureClassModal();
        const classes = (cctx.classes || []).slice().sort((a, b) => a - b);
        if (!classes.includes(cClass)) cClass = classes[0] ?? null;
        const cnt = c => {
            const list = (cctx.students || []).filter(s => Number(s.cls) === c);
            return `${list.filter(s => rowOf(s)).length}/${list.length}`;
        };
        el.querySelector('[data-c-tabs]').innerHTML = classes.map(c => `<button type="button" data-c-cls="${c}" class="sk-btn ${c === cClass ? 'sk-pri' : ''}">${c}반 <span style="font-weight:400">${cnt(c)}</span></button>`).join('')
            || '<span class="text-slate-400">관리할 반이 없습니다.</span>';
        el.querySelector('[data-c-title]').innerText = cClass ? `— ${cClass}반 · 분량 기준 ${limitBytes().toLocaleString()}바이트` : '';
        el.querySelector('[data-c-filter]').value = cFilter;
        const all = cClass ? classStudents() : [];
        const rows = all.map(s => ({ s, r: rowOf(s) }));
        const done = rows.filter(x => x.r).length, over = rows.filter(x => x.r && x.r.over).length;
        el.querySelector('[data-c-sum]').innerHTML = cClass
            ? `${cClass}반 ${all.length}명 중 <span class="sk-ok">작성 ${done}명</span> · <span class="${all.length - done ? 'sk-bad' : 'sk-ok'}">미작성 ${all.length - done}명</span>${over ? ` · <span class="sk-bad">분량 초과 ${over}명</span>` : ''}`
            : '';
        const shown = rows.filter(x => cFilter === 'all' || (cFilter === 'todo' && !x.r) || (cFilter === 'done' && x.r) || (cFilter === 'over' && x.r && x.r.over));
        const td = 'padding:6px 8px;border-top:1px solid #f1f5f9;vertical-align:top';
        el.querySelector('[data-c-body]').innerHTML = shown.length ? shown.map(({ s, r }) => `<tr style="${r ? '' : 'background:#fff7ed'}">
        <td style="${td}" class="font-bold">${esc(s.num)}</td>
        <td style="${td}" class="font-mono">${esc(s.hakbun)}</td>
        <td style="${td}" class="font-semibold text-slate-800" nowrap>${esc(s.name)}</td>
        <td style="${td};max-width:28rem" class="text-slate-600">${r ? `<span title="${esc(r.body)}">${esc(r.body.length > 70 ? r.body.slice(0, 70) + '…' : r.body)}</span>${r.mismatch ? ` <b class="sk-bad">⚠ 학번 ${esc(r.hakbun)}로 저장됨</b>` : ''}` : '<b class="sk-bad">미작성</b>'}</td>
        <td style="${td}" nowrap class="${r && r.over ? 'sk-bad font-bold' : 'text-slate-600'}">${r ? `${r.bytes.toLocaleString()}B · ${r.chars}자${r.over ? ' 초과' : ''}` : ''}</td>
        <td style="${td}" nowrap class="text-slate-500">${r ? esc(fmtAt(r.updated_at)) + (r.local ? ' <b class="sk-bad">이 브라우저만</b>' : r.updated_by ? ' · ' + esc(String(r.updated_by).split('@')[0]) : '') : ''}</td>
        <td style="${td}" nowrap><button type="button" data-c-open="${esc(s.key)}" class="sk-btn ${r ? '' : 'sk-pri'}">${r ? '열기' : '작성하기'}</button></td></tr>`).join('')
            : `<tr><td colspan="7" style="padding:16px;text-align:center" class="text-slate-400">${cClass ? '해당하는 학생이 없습니다.' : ''}</td></tr>`;
    }

    async function copyClass(btn) {
        const list = classStudents().map(s => ({ s, r: rowOf(s) })).filter(x => x.r);
        if (!list.length) { flash(btn, 'fail', '저장한 세특 없음'); return; }
        const text = list.map(({ s, r }) => `${s.hakbun} ${s.name}\n${r.body}`).join('\n\n');
        const ok = await copyText(null, text);
        flash(btn, ok ? 'done' : 'fail', ok ? `${list.length}명 복사됨` : '복사 실패');
        const m = ensureClassModal().querySelector('[data-c-msg]');
        m.className = 'font-bold ' + (ok ? 'sk-ok' : 'sk-bad');
        m.innerText = ok ? `${cClass}반 ${list.length}명의 세특을 학번 순서대로 복사했습니다. (학생마다 '학번 이름' 줄 다음에 세특)` : '자동 복사가 막혔습니다. [CSV 내려받기]를 이용하세요.';
    }

    function csvClass() {
        const all = classStudents();
        if (!all.length) return false;
        const cell = v => { let t = String(v ?? ''); if (/^[=+@]/.test(t)) t = "'" + t; return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };   // =,+,@로 시작하면 엑셀 수식으로 읽히지 않게
        const lines = [['학번', '반', '번호', '이름', '세특', '바이트', '글자수', '저장 시각'].join(',')];
        all.forEach(s => { const r = rowOf(s); lines.push([s.hakbun, s.cls, s.num, s.name, r ? r.body : '', r ? r.bytes : '', r ? r.chars : '', r ? fmtAt(r.updated_at) : ''].map(cell).join(',')); });
        const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `세특_${cctx.subject || ''}_${cctx.examId}회차_${cClass}반_${new Date().toLocaleDateString('sv-SE')}.csv`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        return true;
    }

    // 학번 순서 텍스트 파일 (학생마다 '학번 이름' 줄 → 세특 → 빈 줄). 미작성 학생은 (미작성)
    function txtDownload(allClasses) {
        const list = (cctx.students || []).filter(s => allClasses ? (cctx.classes || []).includes(Number(s.cls)) : Number(s.cls) === cClass)
            .slice().sort((a, b) => String(a.hakbun).localeCompare(String(b.hakbun), undefined, { numeric: true }));
        if (!list.length) return 0;
        const done = list.filter(s => rowOf(s)).length;
        const head = `[${cctx.subject || ''} ${cctx.examId}회차 세특] ${allClasses ? '모든 반' : cClass + '반'} · 작성 ${done}/${list.length}명 · ${new Date().toLocaleString('ko-KR')}`;
        const text = [head, ''].concat(list.map(s => { const r = rowOf(s); return `${s.hakbun} ${s.name}\n${r ? r.body : '(미작성)'}\n`; })).join('\n');
        const blob = new Blob(['\ufeff' + text.replace(/\n/g, '\r\n')], { type: 'text/plain;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `세특_${cctx.subject || ''}_${cctx.examId}회차_${allClasses ? '모든반' : cClass + '반'}_${new Date().toLocaleDateString('sv-SE')}.txt`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        return list.length;
    }

    function openClass(opts) {
        cctx = opts;
        const classes = opts.classes || [];
        if (opts.pickClass && classes.includes(Number(opts.pickClass))) cClass = Number(opts.pickClass);
        else if (!classes.includes(cClass)) cClass = classes.slice().sort((a, b) => a - b)[0] ?? null;
        const el = ensureClassModal();
        el.classList.remove('hidden');
        cRows = {};
        renderClass();
        refreshClass();
    }
    function closeClass() { ensureClassModal().classList.add('hidden'); }

    // Esc: 위에 떠 있는 창부터 닫음 (학생별 세특 창 → 반별 관리 창)
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;
        if (isOpen()) { e.stopImmediatePropagation(); e.stopPropagation(); close(); }
        else if (classOpen()) { e.stopImmediatePropagation(); e.stopPropagation(); closeClass(); }
    }, true);

    const anyOpen = () => isOpen() || classOpen();
    window.SeteukAI = { open, close, hold, isOpen, anyOpen, leaveOk, neisBytes, buildPrompt, splitHakbun, openClass, closeClass, refreshClass };
})();
