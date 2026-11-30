// Sin spec (QA de Agy del 29-11-2026) · El mapa (`/`) con una cuenta suspendida, en Chromium real: el aviso global de suspensión
// se monta encima de `Play` dentro de `main.main--play` (como en `App`), y la página ha de seguir cabiendo en la ventana, sin
// desplazamiento vertical, en escritorio. En un teléfono la página sí se desplaza (RF-10 (024)): ahí no se exige nada.
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import '../../src/styles/tokens.css';
import '../../src/styles/fonts.css';
import '../../src/styles/base.css';
import '../../src/styles/blocks.css';
import '../../src/styles/lots.css';
import '../../src/styles/piezas.css';
import '../../src/components/SiteHeader.css';
import { SessionProvider, type SessionState } from '../../src/app/session';
import type { ListedApice } from '../../src/data/apices';
import { NO_NOTICE } from '../../src/data/constitution/notice';
import { SuspendedNotice } from '../../src/components/SuspendedNotice';
import { Play } from '../../src/pages/Play';
import { listed } from '../../src/testing/listDoubles';

const SUSPENDED: SessionState = { status: 'suspended', uid: 'u1' };
const ITEMS: ListedApice[] = [1, 2, 3].map((n) => listed(n));

let bench: HTMLDivElement | undefined;
let root: Root | undefined;

async function actNow(run: () => void | Promise<void>) {
  const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  scope.IS_REACT_ACT_ENVIRONMENT = true;
  try {
    await act(async () => {
      await run();
    });
  } finally {
    scope.IS_REACT_ACT_ENVIRONMENT = false;
  }
}

async function open(width: number, height: number) {
  await page.viewport(width, height);
  window.localStorage.setItem('apicca:bienvenida', '1');
  history.replaceState(null, '', '/');
  // `#root` es el contenedor que la aplicación real le da a `main` (base.css).
  bench = document.createElement('div');
  bench.id = 'root';
  document.body.append(bench);
  const mounted = createRoot(bench);
  root = mounted;
  await actNow(() =>
    mounted.render(
      <SessionProvider initial={SUSPENDED}>
        <main className="main--play">
          <SuspendedNotice />
          <Play
            source={{ fetchPage: async () => ({ items: ITEMS, cursor: null }) }}
            actionSource={{ list: async () => [], get: async () => null }}
            noticeSource={{ fetchNotice: async () => NO_NOTICE }}
            noticesSource={{ fetchNotices: async () => ({ notices: [], seenAt: null }) }}
          />
        </main>
      </SessionProvider>,
    ),
  );
  await expect.poll(() => bench!.querySelector('.suspended-notice')).toBeTruthy();
  await expect.poll(() => bench!.querySelector('.game-map')).toBeTruthy();
}

afterEach(async () => {
  window.localStorage.removeItem('apicca:bienvenida');
  if (root !== undefined) await actNow(() => root!.unmount());
  root = undefined;
  bench?.remove();
  bench = undefined;
  await page.viewport(1280, 800);
});

describe.each([
  [1280, 800],
  [1440, 900],
  [1024, 768],
])('Mapa con la cuenta suspendida a %i × %i', (width, height) => {
  it('Sin spec (QA de Agy del 29-11-2026): la página cabe en la ventana, sin desplazamiento vertical, y el aviso y el mapa se ven enteros', async () => {
    await open(width, height);
    const doc = document.documentElement;
    expect(doc.scrollHeight).toBeLessThanOrEqual(window.innerHeight);
    const notice = bench!.querySelector<HTMLElement>('.suspended-notice')!.getBoundingClientRect();
    const play = bench!.querySelector<HTMLElement>('.play')!.getBoundingClientRect();
    expect(notice.height).toBeGreaterThan(0);
    expect(play.top).toBeGreaterThanOrEqual(notice.bottom - 1);
    expect(play.bottom).toBeLessThanOrEqual(window.innerHeight + 1);
  });
});
