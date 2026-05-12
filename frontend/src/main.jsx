import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from './App';
import { ThemeProvider } from './context/ThemeContext';
import './theme.css';

// Глобальные стили
const style = document.createElement('style');
style.textContent = `
  :root {
    --bg: #090b16;
    --bg-soft: #101428;
    --card: rgba(22, 29, 53, 0.72);
    --stroke: #2b3a68;
    --text: #e8ecff;
    --muted: #9ba5ca;
    --primary: #6ea8ff;
    --primary-strong: #4778f3;
    --success: #35d7a7;
    --danger: #ff6b7c;
    --header-bg: rgba(8, 11, 24, 0.92);
    --header-border: rgba(255, 255, 255, 0.06);
    --header-shadow: 0 1px 0 rgba(71, 120, 243, 0.2), 0 4px 24px rgba(0, 0, 0, 0.4);
    --header-nav-bg: rgba(255, 255, 255, 0.04);
    --header-nav-border: rgba(255, 255, 255, 0.07);
    --header-text-strong: #ffffff;
    --header-muted: #8a96be;
    --header-link-active: #e8eeff;
    --header-chip-bg: rgba(255, 255, 255, 0.05);
    --header-chip-border: rgba(255, 255, 255, 0.08);
    --header-balance-bg: rgba(53, 215, 167, 0.08);
    --header-balance-border: rgba(53, 215, 167, 0.2);
    --header-balance-text: #35d7a7;
    --header-balance-label: rgba(53, 215, 167, 0.55);
    --header-profile-text: #dde4ff;
    --header-logout: #6b7db3;
    --header-badge-border: rgba(8, 11, 24, 0.9);
    --surface: #1a1a2e;
    --surface-inset: #0d0d1a;
    --surface-glass: rgba(17, 25, 48, 0.84);
    --border-default: #2a2a4a;
    --border-muted: #16213e;
    --pill-bg: #0d0d1a;
    --pill-active: #0f3460;
    --table-head: #16213e;
    --accent-solid: #0f3460;
    --input-bg: rgba(13, 13, 22, 0.92);
    --input-border: rgba(89, 111, 171, 0.42);
    --text-dim: #888;
    --text-soft: #aaa;
    --link-bright: #60a5fa;
    --skeleton: #1a1a2e;
    --home-feature-card: linear-gradient(180deg, rgba(18, 25, 46, 0.9), rgba(14, 20, 37, 0.92));
    --home-band: linear-gradient(135deg, rgba(17, 24, 46, 0.86), rgba(20, 26, 48, 0.8));
    --home-cta: linear-gradient(135deg, rgba(18, 25, 48, 0.9), rgba(15, 22, 40, 0.92));
    --home-inner-stat: rgba(12, 18, 34, 0.8);
    --home-hero-bg: radial-gradient(1200px 600px at 10% 0%, rgba(70,122,243,0.24), transparent 60%), radial-gradient(900px 600px at 95% 10%, rgba(34,197,94,0.16), transparent 62%), linear-gradient(135deg, rgba(15, 22, 43, 0.95), rgba(10, 15, 30, 0.94));
    --home-hero-shadow: 0 25px 60px rgba(5, 9, 22, 0.45);
    --home-hero-foot-border: rgba(97, 122, 186, 0.34);
    --home-decor-square: linear-gradient(180deg, rgba(23, 33, 64, 0.82), rgba(13, 20, 39, 0.82));
    --home-decor-shadow: 0 25px 55px rgba(4, 8, 20, 0.5);
    --on-primary: #ffffff;
    --card-hero-gradient: linear-gradient(135deg, rgba(13, 13, 26, 0.92) 0%, rgba(26, 26, 46, 0.92) 100%);
    --card-hero-gradient-alt: linear-gradient(135deg, rgba(26, 26, 46, 0.9) 0%, rgba(13, 13, 26, 0.9) 100%);
    --card-hero-gradient-soft: linear-gradient(135deg, rgba(13, 13, 26, 0.8) 0%, rgba(26, 26, 46, 0.8) 100%);
    --panel-deep-gradient: linear-gradient(180deg, rgba(20, 26, 48, 0.86), rgba(16, 21, 40, 0.9));
    --panel-deep-gradient-soft: linear-gradient(180deg, rgba(20, 26, 48, 0.88), rgba(16, 21, 40, 0.92));
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }

  html, body, #root {
    min-height: 100%;
  }

  html[data-theme="light"] {
    --bg: #f1f4fd;
    --bg-soft: #ffffff;
    --card: rgba(255, 255, 255, 0.92);
    --stroke: #c8d2ef;
    --text: #0f172a;
    --muted: #64748b;
    --primary: #3b5bdb;
    --primary-strong: #4778f3;
    --success: #059669;
    --danger: #dc2626;
    --header-bg: rgba(255, 255, 255, 0.94);
    --header-border: rgba(15, 23, 42, 0.08);
    --header-shadow: 0 1px 0 rgba(59, 91, 219, 0.12), 0 4px 20px rgba(15, 23, 42, 0.06);
    --header-nav-bg: rgba(59, 91, 219, 0.06);
    --header-nav-border: rgba(59, 91, 219, 0.12);
    --header-text-strong: #0f172a;
    --header-muted: #64748b;
    --header-link-active: #0f172a;
    --header-chip-bg: rgba(15, 23, 42, 0.04);
    --header-chip-border: rgba(15, 23, 42, 0.1);
    --header-balance-bg: rgba(5, 150, 105, 0.1);
    --header-balance-border: rgba(5, 150, 105, 0.28);
    --header-balance-text: #059669;
    --header-balance-label: rgba(5, 150, 105, 0.65);
    --header-profile-text: #1e293b;
    --header-logout: #64748b;
    --header-badge-border: rgba(255, 255, 255, 0.95);
    --surface: #ffffff;
    --surface-inset: #f1f5f9;
    --surface-glass: rgba(255, 255, 255, 0.92);
    --border-default: #e2e8f0;
    --border-muted: #cbd5e1;
    --pill-bg: #f1f5f9;
    --pill-active: rgba(59, 91, 219, 0.14);
    --table-head: #e8ecf4;
    --accent-solid: #2563eb;
    --input-bg: #ffffff;
    --input-border: rgba(59, 91, 219, 0.22);
    --text-dim: #64748b;
    --text-soft: #94a3b8;
    --link-bright: #2563eb;
    --skeleton: #e2e8f0;
    --home-feature-card: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(248, 250, 252, 0.96));
    --home-band: linear-gradient(135deg, rgba(255, 255, 255, 0.95), rgba(241, 244, 253, 0.92));
    --home-cta: linear-gradient(135deg, rgba(255, 255, 255, 0.96), rgba(241, 244, 253, 0.94));
    --home-inner-stat: rgba(255, 255, 255, 0.75);
    --home-hero-bg: radial-gradient(1000px 520px at 12% 0%, rgba(71, 120, 243, 0.14), transparent 58%), radial-gradient(800px 480px at 92% 8%, rgba(124, 58, 237, 0.1), transparent 60%), linear-gradient(135deg, rgba(255, 255, 255, 0.97), rgba(241, 244, 253, 0.99));
    --home-hero-shadow: 0 20px 50px rgba(15, 23, 42, 0.08);
    --home-hero-foot-border: rgba(59, 91, 219, 0.15);
    --home-decor-square: linear-gradient(180deg, rgba(255, 255, 255, 0.95), rgba(241, 244, 253, 0.98));
    --home-decor-shadow: 0 16px 40px rgba(15, 23, 42, 0.1);
    --on-primary: #ffffff;
    --card-hero-gradient: linear-gradient(135deg, rgba(255, 255, 255, 0.98) 0%, rgba(241, 244, 253, 0.96) 100%);
    --card-hero-gradient-alt: linear-gradient(135deg, rgba(248, 250, 252, 0.98) 0%, rgba(241, 244, 253, 0.95) 100%);
    --card-hero-gradient-soft: linear-gradient(135deg, rgba(255, 255, 255, 0.94) 0%, rgba(241, 244, 253, 0.92) 100%);
    --panel-deep-gradient: linear-gradient(180deg, rgba(255, 255, 255, 0.98), rgba(248, 250, 252, 0.94));
    --panel-deep-gradient-soft: linear-gradient(180deg, rgba(255, 255, 255, 0.96), rgba(241, 244, 253, 0.94));
  }

  body {
    background:
      radial-gradient(1200px 800px at 12% -20%, rgba(71, 120, 243, 0.22) 0%, transparent 55%),
      radial-gradient(900px 600px at 90% -20%, rgba(124, 58, 237, 0.2) 0%, transparent 58%),
      var(--bg);
    color: var(--text);
    font-family: Inter, "Segoe UI", Roboto, system-ui, -apple-system, sans-serif;
    letter-spacing: 0.1px;
  }

  html[data-theme="light"] body {
    background:
      radial-gradient(1000px 640px at 8% -10%, rgba(71, 120, 243, 0.12) 0%, transparent 50%),
      radial-gradient(800px 520px at 96% 0%, rgba(124, 58, 237, 0.1) 0%, transparent 52%),
      var(--bg);
  }

  a { color: inherit; }
  button { font-family: inherit; }
  input, select, textarea { font-family: inherit; }

  ::-webkit-scrollbar { width: 8px; height: 8px; }
  ::-webkit-scrollbar-track { background: #0b0e1d; }
  html[data-theme="light"] ::-webkit-scrollbar-track { background: #e2e8f0; }
  ::-webkit-scrollbar-thumb {
    background: linear-gradient(180deg, #2e3d69, #24325a);
    border-radius: 999px;
  }
  html[data-theme="light"] ::-webkit-scrollbar-thumb {
    background: linear-gradient(180deg, #94a3d4, #7c8db8);
  }
  ::-webkit-scrollbar-thumb:hover { background: linear-gradient(180deg, #3d5190, #2f4378); }
  html[data-theme="light"] ::-webkit-scrollbar-thumb:hover { background: linear-gradient(180deg, #6b7fc8, #5a6fa8); }

  button, a {
    transition: opacity 0.18s, transform 0.15s, box-shadow 0.18s, border-color 0.18s;
  }
  button:hover:not(:disabled) { opacity: 0.96; }
  button:active:not(:disabled) { transform: translateY(1px) scale(0.99); }
  button:disabled { opacity: 0.55; cursor: not-allowed; }

  input, select, textarea {
    color: var(--text);
  }
  input:focus, select:focus, textarea:focus {
    border-color: var(--primary) !important;
    box-shadow: 0 0 0 2px rgba(110, 168, 255, 0.24);
  }

  html[data-theme="light"] input:focus,
  html[data-theme="light"] select:focus,
  html[data-theme="light"] textarea:focus {
    box-shadow: 0 0 0 2px rgba(59, 91, 219, 0.2);
  }

  input::placeholder, textarea::placeholder {
    color: var(--muted);
    opacity: 0.85;
  }
`;
document.head.appendChild(style);

// Настройка клиента react-query с базовыми параметрами
const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 30000 },
  },
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);
