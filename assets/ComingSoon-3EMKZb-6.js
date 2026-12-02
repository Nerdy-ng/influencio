import{r as s,j as e,H as w,s as y}from"./index-BsqTcu69.js";const j=new Date("2026-12-12T00:00:00").getTime();function c(a){return String(a).padStart(2,"0")}function N(){const a=s.useRef(null),l=s.useRef(null),d=s.useRef(null),m=s.useRef(null);s.useEffect(()=>{function n(){const t=Math.max(0,j-Date.now());a.current&&(a.current.textContent=c(Math.floor(t/864e5))),l.current&&(l.current.textContent=c(Math.floor(t%864e5/36e5))),d.current&&(d.current.textContent=c(Math.floor(t%36e5/6e4))),m.current&&(m.current.textContent=c(Math.floor(t%6e4/1e3)))}n();const r=setInterval(n,1e3);return()=>clearInterval(r)},[]);const[p,u]=s.useState(""),[g,b]=s.useState(!1),[i,f]=s.useState(null),[x,o]=s.useState("");async function h(n){const r=p.trim();if(!r||!r.includes("@")){o("Please enter a valid email address.");return}o(""),f(n);try{const{error:t}=await y.from("waitlist").insert({email:r,role:n});if(t&&t.code!=="23505")throw t;b(!0)}catch{o("Something went wrong. Please try again.")}finally{f(null)}}return e.jsxs(e.Fragment,{children:[e.jsxs(w,{children:[e.jsx("title",{children:"Brandior — Coming Soon"}),e.jsx("meta",{name:"description",content:"A marketplace built for the African creative economy — connecting brands with talented creators, effortlessly."}),e.jsx("link",{rel:"preconnect",href:"https://fonts.googleapis.com"}),e.jsx("link",{rel:"preconnect",href:"https://fonts.gstatic.com",crossOrigin:"anonymous"}),e.jsx("link",{href:"https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap",rel:"stylesheet"})]}),e.jsx("style",{children:`
        .cs-body {
          background: #0e0020;
          color: #F0EBF8;
          font-family: 'Inter', system-ui, sans-serif;
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 40px 24px;
          position: relative;
          overflow: hidden;
        }
        .cs-body::before {
          content: '';
          position: fixed;
          inset: 0;
          background:
            radial-gradient(ellipse 60% 40% at 50% 0%, rgba(124,58,237,0.18) 0%, transparent 70%),
            radial-gradient(ellipse 40% 30% at 80% 80%, rgba(244,169,66,0.06) 0%, transparent 60%);
          pointer-events: none;
          z-index: 0;
        }
        .cs-page {
          position: relative;
          z-index: 1;
          width: 100%;
          max-width: 680px;
          display: flex;
          flex-direction: column;
          align-items: center;
          animation: csUp 0.8s ease both;
        }
        @keyframes csUp {
          from { opacity: 0; transform: translateY(24px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .cs-wordmark {
          font-family: 'Inter', sans-serif;
          font-weight: 800;
          font-size: 1.125rem;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          color: #F0EBF8;
          margin-bottom: 56px;
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .cs-dot {
          width: 7px; height: 7px;
          border-radius: 50%;
          background: #F4A942;
          display: inline-block;
          flex-shrink: 0;
        }
        .cs-eyebrow {
          font-size: 0.6875rem;
          font-weight: 500;
          letter-spacing: 0.22em;
          text-transform: uppercase;
          color: #F4A942;
          margin-bottom: 20px;
        }
        .cs-h1 {
          font-family: 'Inter', sans-serif;
          font-weight: 800;
          font-size: 2.25rem;
          line-height: 1.15;
          text-align: center;
          color: #F0EBF8;
          margin-bottom: 16px;
          max-width: 560px;
        }
        .cs-sub {
          font-size: 1rem;
          font-weight: 300;
          color: #7a6a90;
          text-align: center;
          line-height: 1.6;
          max-width: 420px;
          margin-bottom: 56px;
        }
        .cs-countdown {
          display: flex;
          gap: 16px;
          align-items: flex-start;
          margin-bottom: 56px;
        }
        .cs-unit {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
          min-width: 80px;
        }
        .cs-digit {
          font-family: 'Inter', sans-serif;
          font-weight: 800;
          font-size: clamp(2.5rem, 8vw, 4.5rem);
          line-height: 1;
          color: #F4A942;
          font-variant-numeric: tabular-nums;
          letter-spacing: -0.02em;
        }
        .cs-unit-label {
          font-size: 0.625rem;
          font-weight: 500;
          letter-spacing: 0.2em;
          text-transform: uppercase;
          color: #7a6a90;
        }
        .cs-sep {
          font-family: 'Inter', sans-serif;
          font-size: clamp(2rem, 6vw, 3.5rem);
          color: rgba(124,58,237,0.18);
          line-height: 1;
          margin-top: 4px;
          user-select: none;
        }
        .cs-divider {
          width: 100%;
          height: 1px;
          background: rgba(240,235,248,0.08);
          margin-bottom: 40px;
        }
        .cs-form-wrap {
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
        }
        .cs-form-label {
          font-size: 0.8125rem;
          color: #7a6a90;
          text-align: center;
        }
        .cs-form-row {
          display: flex;
          width: 100%;
          max-width: 420px;
        }
        .cs-input {
          flex: 1;
          background: #180430;
          border: 1px solid rgba(124,58,237,0.18);
          border-radius: 10px;
          padding: 13px 16px;
          font-family: 'DM Sans', sans-serif;
          font-size: 0.9375rem;
          color: #F0EBF8;
          outline: none;
          transition: border-color 0.2s;
        }
        .cs-input::placeholder { color: #7a6a90; }
        .cs-input:focus { border-color: #7c3aed; }
        .cs-btn {
          background: #F4A942;
          color: #0e0020;
          border: none;
          border-radius: 10px;
          padding: 13px 22px;
          font-family: 'Inter', sans-serif;
          font-weight: 700;
          font-size: 0.875rem;
          cursor: pointer;
          white-space: nowrap;
          transition: opacity 0.15s, transform 0.1s;
        }
        .cs-btn:hover { opacity: 0.88; }
        .cs-btn:active { transform: scale(0.97); }
        .cs-btn-row {
          display: flex;
          gap: 12px;
          width: 100%;
          max-width: 420px;
        }
        .cs-btn-brand {
          flex: 1;
          background: #7c3aed;
          color: #fff;
        }
        .cs-btn-brand:hover { opacity: 0.88; }
        .cs-btn-creator {
          flex: 1;
          background: #F4A942;
          color: #0e0020;
        }
        .cs-btn-creator:hover { opacity: 0.88; }
        .cs-btn:disabled { opacity: 0.6; cursor: not-allowed; }
        .cs-success {
          display: none;
          font-size: 0.875rem;
          color: #F4A942;
          text-align: center;
        }
        .cs-footer {
          margin-top: 48px;
          display: flex;
          gap: 24px;
          align-items: center;
          flex-wrap: wrap;
          justify-content: center;
        }
        .cs-footer a {
          font-size: 0.8125rem;
          color: #7a6a90;
          text-decoration: none;
          transition: color 0.15s;
        }
        .cs-footer a:hover { color: #F0EBF8; }
        .cs-signin { color: #7c3aed !important; font-weight: 500; }
        .cs-signin:hover { color: #9f6ff0 !important; }
        @media (max-width: 480px) {
          .cs-countdown { gap: 8px; }
          .cs-unit { min-width: 60px; }
          .cs-sep { display: none; }
          .cs-form-row { flex-direction: column; }
          .cs-btn { width: 100%; text-align: center; }
        }
      `}),e.jsx("div",{className:"cs-body",children:e.jsxs("div",{className:"cs-page",children:[e.jsxs("div",{className:"cs-wordmark",children:[e.jsx("img",{src:"/logo.png",alt:"Brandior logo",style:{width:"32px",height:"32px",objectFit:"contain"}}),"Brandior"]}),e.jsx("p",{className:"cs-eyebrow",children:"Coming Soon"}),e.jsx("h1",{className:"cs-h1",children:"Something big is coming to Nigeria."}),e.jsxs("div",{className:"cs-countdown",children:[e.jsxs("div",{className:"cs-unit",children:[e.jsx("span",{className:"cs-digit",ref:a,children:"30"}),e.jsx("span",{className:"cs-unit-label",children:"Days"})]}),e.jsx("span",{className:"cs-sep",children:":"}),e.jsxs("div",{className:"cs-unit",children:[e.jsx("span",{className:"cs-digit",ref:l,children:"00"}),e.jsx("span",{className:"cs-unit-label",children:"Hours"})]}),e.jsx("span",{className:"cs-sep",children:":"}),e.jsxs("div",{className:"cs-unit",children:[e.jsx("span",{className:"cs-digit",ref:d,children:"00"}),e.jsx("span",{className:"cs-unit-label",children:"Minutes"})]}),e.jsx("span",{className:"cs-sep",children:":"}),e.jsxs("div",{className:"cs-unit",children:[e.jsx("span",{className:"cs-digit",ref:m,children:"00"}),e.jsx("span",{className:"cs-unit-label",children:"Seconds"})]})]}),e.jsx("div",{className:"cs-divider"}),e.jsx("div",{className:"cs-form-wrap",children:g?e.jsx("p",{className:"cs-success",style:{display:"block"},children:"You're on the list! We'll let you know the moment we launch."}):e.jsxs(e.Fragment,{children:[e.jsx("p",{className:"cs-form-label",children:"Be the first to know when we launch."}),e.jsx("div",{className:"cs-form-row",children:e.jsx("input",{type:"email",className:"cs-input",placeholder:"your@email.com",autoComplete:"email",value:p,onChange:n=>{u(n.target.value),o("")}})}),e.jsxs("div",{className:"cs-btn-row",children:[e.jsx("button",{className:"cs-btn cs-btn-brand",onClick:()=>h("brand"),disabled:!!i,children:i==="brand"?"...":"I'm a Brand"}),e.jsx("button",{className:"cs-btn cs-btn-creator",onClick:()=>h("creator"),disabled:!!i,children:i==="creator"?"...":"I'm a Creator"})]}),x&&e.jsx("p",{style:{fontSize:"0.8125rem",color:"#ef4444",textAlign:"center"},children:x})]})}),e.jsxs("div",{className:"cs-footer",children:[e.jsx("a",{href:"https://app.brandior.africa/login",className:"cs-signin",children:"Already have an account? Sign in →"}),e.jsx("a",{href:"mailto:support@brandior.africa",children:"Contact us"})]})]})})]})}export{N as default};
