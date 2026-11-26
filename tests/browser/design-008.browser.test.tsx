// Medidas de la spec 008 en Chromium real (sistema «E3 · Celda»: radio 0, sin cajas, escala de texto del sistema): campos
// de 48 px con borde de 3 px, acción principal de 52 px, controles de texto y de ícono de 44 px y foco a 3 px (RF-2 (008),
// RF-3 (008)), cabecera y pie (RF-4 (008), RF-5 (008)) entrar (RF-7 (008)) Documentación (RF-10 (008)) y Constitución (RF-11 (008)), a 360 y 1280 px. Cada página suma aquí sus medidas al llegar su turno (D-5 (008)).
// RF-11 (021) sustituye el inicio (RF-6 (008)), Mi tablero (RF-8 (008)) y Prototipado (RF-9 (008)): sus medidas salen con
// esas páginas, y los enlaces del menú se miden en el menú de juego (RF-13 (021), D-T24 (021)).
import { afterEach, describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import '../../src/styles/tokens.css';
import '../../src/styles/fonts.css';
import '../../src/styles/base.css';
import '../../src/styles/blocks.css';
import '../../src/styles/lots.css';
import '../../src/styles/piezas.css';
import { SessionProvider, type SessionState } from '../../src/app/session';
import { SiteHeader } from '../../src/components/SiteHeader';
import { SiteFooter } from '../../src/components/SiteFooter';
import { LoginPage } from '../../src/pages/Login';
import { Documentation } from '../../src/pages/Documentation';
import { ConstitutionPage } from '../../src/pages/ConstitutionPage';

let bench: HTMLDivElement | undefined;

/** Monta HTML de prueba aparte de la app y devuelve el contenedor. */
function mount(html: string): HTMLDivElement {
  bench?.remove();
  bench = document.createElement('div');
  bench.innerHTML = html;
  document.body.append(bench);
  return bench;
}

afterEach(async () => {
  bench?.remove();
  bench = undefined;
  document.documentElement.removeAttribute('data-theme');
  await page.viewport(1280, 800);
});

describe.each([360, 1280])('controles a %i px', (width) => {
  it('RF-2 (008) · 2.1: la acción principal mide 52 px y la secundaria y la destructiva, de texto subrayado, 44 px como mínimo', async () => {
    await page.viewport(width, 800);
    const box = mount(`
      <button class="block action-primary">Principal</button>
      <button class="block action-secondary">Secundario</button>
      <button class="block action-destructive">Destructivo</button>
      <a class="block action-secondary" href="#x">Enlace</a>`);
    const all = [...box.querySelectorAll<HTMLElement>('button, a')];
    expect(all).toHaveLength(4);
    for (const el of all) {
      const height = el.getBoundingClientRect().height;
      if (el.matches('.action-primary')) expect(height, el.outerHTML).toBe(52);
      else expect(height, el.outerHTML).toBeGreaterThanOrEqual(44);
    }
  });

  it('RF-2 (008) · 2.2: el botón de ícono sigue midiendo 44 × 44', async () => {
    await page.viewport(width, 800);
    const box = mount('<button class="icon-button" aria-label="Cambiar tema">T</button>');
    const rect = box.querySelector('button')!.getBoundingClientRect();
    expect([rect.width, rect.height]).toEqual([44, 44]);
  });

  it.each([['input type="text"'], ['select']])('RF-2 (008) · 2.3: «%s» mide 48 px, es cuadrado y lleva borde de 3 px', async (tag) => {
    await page.viewport(width, 800);
    const name = tag.split(' ')[0]!;
    const box = mount(`<${tag} class="block" aria-label="Campo">${name === 'input' ? '' : `</${name}>`}`);
    const el = box.querySelector<HTMLElement>(name)!;
    const style = getComputedStyle(el);
    expect(el.getBoundingClientRect().height).toBe(48);
    for (const corner of ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomLeftRadius', 'borderBottomRightRadius'] as const) {
      expect(style[corner]).toBe('0px');
    }
    expect(style.borderTopWidth).toBe('3px');
    expect(style.borderLeftWidth).toBe('3px');
  });

  it('RF-2 (008) · 2.3: el área de texto mide 48 px como mínimo', async () => {
    await page.viewport(width, 800);
    const box = mount('<textarea class="block" rows="1" aria-label="Campo"></textarea>');
    const el = box.querySelector('textarea')!;
    expect(el.getBoundingClientRect().height).toBeGreaterThanOrEqual(48);
    expect(getComputedStyle(el).borderTopLeftRadius).toBe('0px');
    expect(getComputedStyle(el).borderTopWidth).toBe('3px');
  });

  it('RF-3 (008) · 3.1: el foco de teclado es un contorno de 3 px separado 3 px', async () => {
    await page.viewport(width, 800);
    const box = mount('<button class="block action-secondary">Uno</button><button class="block action-secondary">Dos</button>');
    box.querySelector('button')!.focus();
    await userEvent.keyboard('{Tab}');
    const active = document.activeElement as HTMLElement;
    expect(active.textContent).toBe('Dos');
    const style = getComputedStyle(active);
    expect(style.outlineWidth).toBe('3px');
    expect(style.outlineOffset).toBe('3px');
  });
});

const PERSON: SessionState = { status: 'person', uid: 'u1', role: 'member', username: 'ana' };
const VISITOR: SessionState = { status: 'visitor' };

/** Monta cabecera y pie reales con la sesión dada, en la ruta dada. */
async function showChrome(session: SessionState, path = '/foro') {
  history.replaceState(null, '', path);
  bench?.remove();
  bench = document.createElement('div');
  document.body.append(bench);
  const root = createRoot(bench);
  const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  scope.IS_REACT_ACT_ENVIRONMENT = true;
  try {
    await act(async () => {
      root.render(
        <SessionProvider initial={session}>
          <SiteHeader />
          <SiteFooter />
        </SessionProvider>,
      );
    });
  } finally {
    scope.IS_REACT_ACT_ENVIRONMENT = false;
  }
  await new Promise((done) => setTimeout(done, 50));
  return bench;
}

describe.each([360, 1280])('cabecera y pie a %i px', (width) => {
  it('RF-4 (008) · 4.1: la cabecera va de lado a lado, mide 64 px como mínimo, no lleva borde ni sombra y deja un margen lateral de 12 o 24 px', async () => {
    await page.viewport(width, 800);
    const box = await showChrome(VISITOR);
    const header = box.querySelector<HTMLElement>('header.site-header')!;
    const inner = box.querySelector<HTMLElement>('header > .site-header__inner')!;
    const style = getComputedStyle(inner);
    const frame = getComputedStyle(header);
    expect(header.getBoundingClientRect().height).toBeGreaterThanOrEqual(64);
    // «E3 · Celda»: sin caja; el aire la separa de la página.
    for (const side of ['borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth'] as const) expect(frame[side]).toBe('0px');
    expect(frame.boxShadow).toBe('none');
    expect(style.maxWidth).toBe('none');
    expect(style.paddingLeft).toBe(width === 1280 ? '24px' : '12px');
    expect(style.paddingRight).toBe(style.paddingLeft);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width);
  });

  it('RF-4 (008) · 4.2, 4.3, RF-13 (021) · 13.1: enlaces de 15/700 en mayúsculas y 44 px de alto; el vigente en 800 con borde inferior de 3 px en tinta', async () => {
    await page.viewport(width, 800);
    const box = await showChrome(VISITOR, '/foro');
    // D-T24 (021): los destinos van en el menú de juego, tras «Menú»; se abre para medirlos.
    box.querySelector<HTMLButtonElement>('header button[aria-haspopup="dialog"]')!.click();
    await new Promise((done) => setTimeout(done, 50));
    // Desde 1100 px la cabecera muestra las secciones y el menú no las repite (su nav se oculta); el resto se mide abajo.
    if (width >= 1100) {
      for (const link of box.querySelectorAll<HTMLElement>('dialog nav.game-menu__nav a')) expect(link.getBoundingClientRect().height, link.textContent!).toBe(0);
      return;
    }
    const links = [...box.querySelectorAll<HTMLElement>('dialog nav a')];
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      const style = getComputedStyle(link);
      expect(style.fontSize, link.textContent!).toBe('15px');
      expect(style.textTransform, link.textContent!).toBe('uppercase');
      expect(link.getBoundingClientRect().height, link.textContent!).toBe(44);
      expect(style.paddingLeft).toBe('10px');
    }
    const current = box.querySelector<HTMLElement>('dialog nav a[aria-current="page"]')!;
    const style = getComputedStyle(current);
    expect(style.fontWeight).toBe('800');
    expect(style.borderBottomWidth).toBe('3px');
    expect(style.borderBottomStyle).toBe('solid');
    expect(style.borderBottomColor).toBe(style.color);
    const other = links.find((l) => l !== current)!;
    expect(getComputedStyle(other).fontWeight).toBe('700');
    expect(getComputedStyle(other).borderBottomColor).toBe('rgba(0, 0, 0, 0)');
  });

  it('RF-4 (008) · 4.4: «Entrar» es un enlace de texto subrayado, sin caja, de 44 px de alto', async () => {
    await page.viewport(width, 800);
    const box = await showChrome(VISITOR);
    const enter = box.querySelector<HTMLElement>('header .site-header__actions a.c-enlace[href="/entrar"]')!;
    expect(enter.getBoundingClientRect().height).toBe(44);
    const style = getComputedStyle(enter);
    expect(style.borderTopWidth).toBe('0px');
    expect(style.borderBottomWidth).toBe('0px');
    expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(style.textTransform).toBe('uppercase');
    // La raya de tinta de 2 px es el pseudo-elemento: el texto se subraya sin caja.
    const rule = getComputedStyle(enter, '::after');
    expect(rule.height).toBe('2px');
    expect(rule.backgroundColor).toBe(style.color);
  });

  // «E3 · Celda» en forma redonda: la inicial va dentro de un disco de contorno de tinta y sin relleno (ya no es un hexágono ni un cuadrado de charcoal).
  it('RF-4 (008) · 4.5, RF-15 (019) · 15.1: la inicial va en una celda de 44 px de ancho, de contorno de tinta y sin relleno, con la letra en lead/800 y en tinta', async () => {
    await page.viewport(width, 800);
    const box = await showChrome(PERSON);
    const probe = document.createElement('i');
    probe.style.cssText = 'color:var(--text);font-size:var(--type-lead-size)';
    box.append(probe);
    const expected = getComputedStyle(probe);
    const celda = box.querySelector<HTMLElement>('header .account-celda')!;
    expect(celda.getBoundingClientRect().width).toBe(44);
    // El disco es un círculo: el alto es el ancho (antes, la caja de un hexágono).
    expect(celda.getBoundingClientRect().height).toBe(44);
    expect(celda.querySelector('polygon')).toBeNull();
    const disco = getComputedStyle(celda.querySelector('.account-celda__forma circle')!);
    expect(disco.fill).toBe('none');
    expect(disco.stroke).toBe(expected.color);
    expect(disco.strokeWidth).toBe('2px');
    const letter = box.querySelector<HTMLElement>('header .account-celda__letra')!;
    const style = getComputedStyle(letter);
    expect(letter.textContent).toBe('A');
    expect(style.borderTopLeftRadius).toBe('0px'); // RF-3 (019) · 3.3: sin formas redondas
    expect(style.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(style.color).toBe(expected.color);
    expect(style.fontSize).toBe(expected.fontSize);
    expect(style.fontWeight).toBe('800');
  });

  it('RF-5 (008) · 5.1–5.2: el pie usa footer-bg y una columna de 1200 px con 28 px arriba y abajo', async () => {
    await page.viewport(width, 800);
    const box = await showChrome(VISITOR);
    const probe = document.createElement('i');
    probe.style.cssText = 'background-color:var(--footer-bg)';
    box.append(probe);
    const expected = getComputedStyle(probe);
    const footer = box.querySelector<HTMLElement>('footer')!;
    expect(getComputedStyle(footer).backgroundColor).toBe(expected.backgroundColor);
    const inner = footer.querySelector<HTMLElement>('.site-footer__inner')!;
    const style = getComputedStyle(inner);
    expect(style.maxWidth).toBe('1200px');
    expect(style.paddingTop).toBe('28px');
    expect(style.paddingBottom).toBe('28px');
    expect(style.paddingLeft).toBe(width === 1280 ? '48px' : '16px');
  });
});

describe.each([360, 1280])('entrar a %i px', (width) => {
  async function showLogin() {
    bench?.remove();
    bench = document.createElement('div');
    document.body.append(bench);
    const root = createRoot(bench);
    const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    scope.IS_REACT_ACT_ENVIRONMENT = true;
    try {
      await act(async () => {
        root.render(
          <SessionProvider initial={VISITOR}>
            <main>
              <LoginPage />
            </main>
          </SessionProvider>,
        );
      });
    } finally {
      scope.IS_REACT_ACT_ENVIRONMENT = false;
    }
    return bench;
  }

  it('RF-7 (008) · 7.1: el lote mide 440 px como máximo, centrado, con clamp(48px, 8vw, 96px) arriba y abajo', async () => {
    await page.viewport(width, 800);
    const box = await showLogin();
    const probe = document.createElement('i');
    probe.style.marginTop = 'clamp(48px, 8vw, 96px)';
    box.append(probe);
    const expected = getComputedStyle(probe).marginTop;
    const lot = box.querySelector<HTMLElement>('main > .lot')!;
    const style = getComputedStyle(lot);
    expect(parseFloat(style.maxWidth)).toBe(440);
    expect(lot.getBoundingClientRect().width).toBeLessThanOrEqual(440);
    expect(style.marginTop).toBe(expected);
    expect(style.marginBottom).toBe(expected);
  });

  it('RF-7 (008) · 7.2, RF-2 (019): el título mide clamp(32px, 5vw, 48px) en peso 800 y las etiquetas son rótulos de campo (15 px, 800, mayúsculas)', async () => {
    await page.viewport(width, 800);
    const box = await showLogin();
    const probe = document.createElement('i');
    probe.style.fontSize = 'var(--type-display-size)'; // RF-2 (019)
    box.append(probe);
    const h1 = getComputedStyle(box.querySelector('h1')!);
    expect(h1.fontSize).toBe(getComputedStyle(probe).fontSize);
    expect(h1.fontWeight).toBe('800');
    const labels = [...box.querySelectorAll<HTMLElement>('.sign-in-form label')];
    expect(labels).toHaveLength(2);
    for (const label of labels) {
      const style = getComputedStyle(label);
      expect(style.fontSize).toBe('15px');
      expect(style.fontWeight).toBe('800');
      expect(style.textTransform).toBe('uppercase');
    }
  });

  it('RF-7 (008) · 7.3: los campos se separan 18 px entre sí', async () => {
    await page.viewport(width, 800);
    const box = await showLogin();
    const email = box.querySelector<HTMLElement>('input[type="email"]')!.closest('label')!.getBoundingClientRect();
    const passwordWrap = box.querySelector<HTMLElement>('.sign-in-form__password')!.getBoundingClientRect();
    expect(passwordWrap.top - email.bottom).toBe(18);
    const submit = box.querySelector<HTMLElement>('.sign-in-form > button[type="submit"]')!.getBoundingClientRect();
    expect(submit.top - passwordWrap.bottom).toBe(18);
  });

  it('RF-7 (008) · 7.4: «Mostrar contraseña» mide 44 px, va dentro del campo, a la derecha, y el texto no lo pisa', async () => {
    await page.viewport(width, 800);
    const box = await showLogin();
    const input = box.querySelector<HTMLInputElement>('input[type="password"]')!;
    const field = input.getBoundingClientRect();
    const eye = box.querySelector<HTMLElement>('.sign-in-form__reveal')!.getBoundingClientRect();
    expect([eye.width, eye.height]).toEqual([44, 44]);
    expect(field.height).toBe(48);
    expect(eye.left).toBeGreaterThanOrEqual(field.left);
    expect(eye.right).toBeLessThanOrEqual(field.right);
    expect(eye.top).toBeGreaterThanOrEqual(field.top);
    expect(eye.bottom).toBeLessThanOrEqual(field.bottom);
    expect(field.right - eye.right).toBeLessThanOrEqual(8);
    expect(parseFloat(getComputedStyle(input).paddingRight)).toBeGreaterThanOrEqual(field.right - eye.left);
  });
});

describe.each([360, 1280])('Documentación a %i px', (width) => {
  const index = {
    secciones: [
      { titulo: 'Empezar', articulos: [{ slug: 'uno', archivo: '01.md' }, { slug: 'dos', archivo: '02.md' }] },
      { titulo: 'Conceptos', articulos: [{ slug: 'tres', archivo: '03.md' }] },
    ],
  };
  const files = {
    '01.md': '# Uno\n\nPrimer párrafo.\n\nOtro párrafo.',
    '02.md': '# Dos\n\nPrimer párrafo del dos.\n\n## Subtítulo\n\nTexto.',
    '03.md': '# Tres\n\nTexto.',
  };

  async function showDocs() {
    await page.viewport(width, 800);
    history.replaceState(null, '', '/documentacion/dos');
    bench?.remove();
    bench = document.createElement('div');
    document.body.append(bench);
    const root = createRoot(bench);
    const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    scope.IS_REACT_ACT_ENVIRONMENT = true;
    try {
      await act(async () => {
        root.render(
          <SessionProvider initial={PERSON}>
            <main>
              <Documentation slug="dos" index={index} loadArticles={async () => files} />
            </main>
          </SessionProvider>,
        );
      });
    } finally {
      scope.IS_REACT_ACT_ENVIRONMENT = false;
    }
    await new Promise((done) => setTimeout(done, 50));
    return bench;
  }

  function resolve(box: HTMLElement, property: 'marginTop' | 'fontSize', expression: string): string {
    const probe = document.createElement('i');
    probe.style[property] = expression;
    box.append(probe);
    const value = getComputedStyle(probe)[property];
    probe.remove();
    return value;
  }

  it('RF-10 (008) · 10.1: la columna mide 1040 px como máximo, centrada, con clamp(48px, 6vw, 96px) arriba y abajo y 48/64 px entre bloques', async () => {
    const box = await showDocs();
    const docs = box.querySelector<HTMLElement>('.documentation')!;
    const style = getComputedStyle(docs);
    expect(docs.getBoundingClientRect().width).toBeLessThanOrEqual(1040);
    expect(style.paddingTop).toBe(resolve(box, 'marginTop', 'clamp(48px, 6vw, 96px)'));
    expect(style.marginBottom).toBe(resolve(box, 'marginTop', 'clamp(48px, 6vw, 96px)'));
    expect(style.rowGap).toBe('48px');
    expect(style.columnGap).toBe('64px');
  });

  it('RF-10 (008) · 10.2: el índice mide 200 px a 1280 px; los enlaces, 15 px y el vigente en 800 sin subrayado', async () => {
    const box = await showDocs();
    const nav = box.querySelector<HTMLElement>('.documentation__index')!;
    if (width === 1280) expect(nav.getBoundingClientRect().width).toBe(200);
    const current = nav.querySelector<HTMLElement>('[aria-current="page"]')!;
    expect(getComputedStyle(current).fontSize).toBe('15px');
    expect(getComputedStyle(current).fontWeight).toBe('800');
    expect(getComputedStyle(current).textDecorationLine).toBe('none');
    expect(getComputedStyle(nav.querySelector('a:not([aria-current])')!).fontWeight).not.toBe('800');
  });

  it('RF-10 (008) · 10.3: los títulos de grupo van en mayúsculas, 14 px, peso 800 y .06em de espaciado', async () => {
    const box = await showDocs();
    const title = getComputedStyle(box.querySelector('.documentation__section-title')!);
    expect(title.textTransform).toBe('uppercase');
    expect(title.fontSize).toBe('14px');
    expect(title.fontWeight).toBe('800');
    expect(parseFloat(title.letterSpacing)).toBeCloseTo(0.84, 2);
  });

  it('RF-10 (008) · 10.4: el artículo mide 680 px como máximo y separa sus bloques 36 px', async () => {
    const box = await showDocs();
    const article = box.querySelector<HTMLElement>('.documentation__article')!;
    expect(article.getBoundingClientRect().width).toBeLessThanOrEqual(680);
    expect(getComputedStyle(article).rowGap).toBe('36px');
  });

  it('RF-10 (008) · 10.5, RF-2 (019): migas en lead; título display/1,15; primer párrafo lead; subtítulos doc-heading', async () => {
    const box = await showDocs();
    const lead = resolve(box, 'fontSize', 'var(--type-lead-size)');
    expect(getComputedStyle(box.querySelector('.documentation__crumb')!).fontSize).toBe(lead);
    const h1 = getComputedStyle(box.querySelector('.documentation__article h1')!);
    const size = resolve(box, 'fontSize', 'var(--type-display-size)'); // RF-2 (019)
    expect(h1.fontSize).toBe(size);
    expect(parseFloat(h1.lineHeight)).toBeCloseTo(parseFloat(size) * 1.15, 1);
    const intro = getComputedStyle(box.querySelector('.documentation__article h1 ~ p')!);
    expect(intro.fontSize).toBe(lead);
    expect(intro.color).toBe(getComputedStyle(box.querySelector('.documentation__crumb')!).color);
    const h2 = getComputedStyle(box.querySelector('.documentation__article h2')!);
    expect(h2.fontSize).toBe(resolve(box, 'fontSize', 'var(--type-doc-heading-size)'));
    expect(h2.fontWeight).toBe('800');
  });

  it('RF-10 (008) · 10.6: anterior y siguiente van como texto subrayado de 15 px y peso 700, bajo un filete de tinta con 24 px de separación', async () => {
    const box = await showDocs();
    const pager = box.querySelector<HTMLElement>('.documentation__pager')!;
    const style = getComputedStyle(pager);
    expect(['1px', '1.5px']).toContain(style.borderTopWidth);
    expect(style.borderTopColor).toBe(style.color);
    expect(style.paddingTop).toBe('24px');
    const links = [...pager.querySelectorAll<HTMLElement>('a')];
    expect(links.map((a) => a.textContent)).toEqual(['← Uno', 'Tres →']);
    for (const a of links) {
      const l = getComputedStyle(a);
      expect(l.fontSize).toBe('15px');
      expect(l.fontWeight).toBe('700');
      expect(l.textDecorationLine).toBe('underline');
    }
  });
});

describe.each([360, 1280])('Constitución a %i px', (width) => {
  const T0 = Date.parse('2026-09-03T15:00:00Z');
  const ids = ['a', 'b', 'c'];
  const sections = ids.map((id) => ({ id, title: `Principio ${id}`, text: `Texto de ${id}.`, updatedAt: T0, isRetired: false, retiredAt: null }));
  const sectionsSource = {
    onState: (cb: (s: unknown) => void) => { cb({ isOpen: true, openedAt: null, order: ids, updatedAt: T0, logSeq: 0 }); return () => undefined; },
    onSections: (_a: unknown, cb: (s: unknown) => void) => { cb(sections); return () => undefined; },
    onMeta: (_a: unknown, _id: string, cb: (m: unknown) => void) => { cb(null); return () => undefined; },
    onVersions: (_a: unknown, _id: string, cb: (v: unknown) => void) => { cb([]); return () => undefined; },
    onLog: (_a: unknown, cb: (v: unknown) => void) => { cb([]); return () => undefined; },
  };

  async function showConstitution() {
    await page.viewport(width, 800);
    bench?.remove();
    bench = document.createElement('div');
    document.body.append(bench);
    const root = createRoot(bench);
    const scope = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    scope.IS_REACT_ACT_ENVIRONMENT = true;
    try {
      await act(async () => {
        root.render(
          <SessionProvider initial={VISITOR}>
            <main>
              <ConstitutionPage
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                sectionsSource={sectionsSource as any}
                documentsSource={{ fetchPage: async () => ({ items: [], cursor: null }), onDocument: () => () => undefined, onVersions: () => () => undefined }}
              />
            </main>
          </SessionProvider>,
        );
      });
    } finally {
      scope.IS_REACT_ACT_ENVIRONMENT = false;
    }
    await new Promise((done) => setTimeout(done, 80));
    return bench;
  }

  function resolve(box: HTMLElement, property: 'marginTop' | 'fontSize', expression: string): string {
    const probe = document.createElement('i');
    probe.style[property] = expression;
    box.append(probe);
    const value = getComputedStyle(probe)[property];
    probe.remove();
    return value;
  }

  it('RF-11 (008) · 11.1: la columna mide 800 px como máximo, centrada, con clamp(48px, 6vw, 96px) arriba y abajo y 40 px entre bloques', async () => {
    const box = await showConstitution();
    const root = box.querySelector<HTMLElement>('.constitution')!;
    const style = getComputedStyle(root);
    expect(root.getBoundingClientRect().width).toBeLessThanOrEqual(800);
    expect(style.paddingTop).toBe(resolve(box, 'marginTop', 'clamp(48px, 6vw, 96px)'));
    expect(style.marginBottom).toBe(resolve(box, 'marginTop', 'clamp(48px, 6vw, 96px)'));
    expect(style.rowGap).toBe('40px');
  });

  it('RF-11 (008) · 11.2, RF-2 (019): el título usa display con línea 1,15; la entrada, lead en text-muted y la cabecera se cierra con un filete de tinta', async () => {
    const box = await showConstitution();
    const h1 = getComputedStyle(box.querySelector('h1')!);
    const size = resolve(box, 'fontSize', 'var(--type-display-size)'); // RF-2 (019)
    expect(h1.fontSize).toBe(size);
    expect(parseFloat(h1.lineHeight)).toBeCloseTo(parseFloat(size) * 1.15, 1);
    const lead = box.querySelector<HTMLElement>('.constitution__lead')!;
    expect(lead.textContent).toBe('Siete principios mandan sobre todo lo demás: sobre cada función, cada spec y cada línea de código.');
    expect(getComputedStyle(lead).fontSize).toBe(resolve(box, 'fontSize', 'var(--type-lead-size)'));
    expect(getComputedStyle(lead).color).toBe(getComputedStyle(box.querySelector('.constitution__updated')!).color);
    const head = getComputedStyle(box.querySelector('.constitution__head')!);
    expect(['1px', '1.5px']).toContain(head.borderBottomWidth);
    expect(head.borderBottomColor).toBe(head.color);
  });

  it('RF-11 (008) · 11.3: las secciones no son cajas: sin radio, sombra ni borde a los lados, con un filete arriba y clamp(20px, 4vw, 28px) de aire arriba y abajo', async () => {
    const box = await showConstitution();
    const cards = [...box.querySelectorAll<HTMLElement>('article.section-block')];
    expect(cards).toHaveLength(3);
    const style = getComputedStyle(cards[0]!);
    expect(style.borderTopLeftRadius).toBe('0px');
    expect(style.boxShadow).toBe('none');
    for (const side of ['borderRightWidth', 'borderBottomWidth', 'borderLeftWidth'] as const) expect(style[side], side).toBe('0px');
    expect(['1px', '1.5px']).toContain(style.borderTopWidth);
    expect(style.paddingTop).toBe(resolve(box, 'marginTop', 'clamp(20px, 4vw, 28px)'));
    expect(style.paddingBottom).toBe(style.paddingTop);
    // Las secciones van una tras otra, sin separación: el filete de cada una es lo que las parte.
    expect(cards[1]!.getBoundingClientRect().top - cards[0]!.getBoundingClientRect().bottom).toBe(0);
  });

  it('RF-11 (008) · 11.4: el numeral es de 34 px y peso 800; el título, 18/800/1,25; el texto, 16 px con línea 1,55', async () => {
    const box = await showConstitution();
    const card = box.querySelector<HTMLElement>('article.section-block')!;
    const number = getComputedStyle(card.querySelector('.section-block__number')!);
    expect(number.fontSize).toBe('34px');
    expect(number.fontWeight).toBe('800');
    const h2 = getComputedStyle(card.querySelector('h2')!);
    expect(h2.fontSize).toBe('18px');
    expect(h2.fontWeight).toBe('800');
    expect(parseFloat(h2.lineHeight)).toBeCloseTo(22.5, 1);
    const text = getComputedStyle(card.querySelector('.section-content p')!);
    expect(text.fontSize).toBe('16px');
    expect(parseFloat(text.lineHeight)).toBeCloseTo(24.8, 1);
  });

  it('RF-11 (008) · 11.5: la lista abre con un filete de tinta, sin línea vertical ni tramos que unan las secciones, y sin sangría a la izquierda', async () => {
    const box = await showConstitution();
    const list = box.querySelector<HTMLElement>('.constitution__list')!;
    const style = getComputedStyle(list);
    expect(['1px', '1.5px']).toContain(style.borderTopWidth);
    expect(style.borderTopColor).toBe(style.color);
    expect(style.paddingLeft).toBe('0px');
    // La línea vertical de 3 px y sus tramos de unión del diseño anterior ya no se dibujan.
    expect(getComputedStyle(list, '::before').content).toBe('none');
    const items = [...list.querySelectorAll<HTMLElement>('.constitution__item')];
    expect(items).toHaveLength(3);
    expect(getComputedStyle(items[0]!, '::before').content).toBe('none');
    const card = list.querySelector('article')!.getBoundingClientRect();
    expect(card.left - list.getBoundingClientRect().left).toBe(0);
  });

  it('RF-11 (008) · 11.6: el pie va en 14 px y text-muted, alineado con las secciones, después de ellas', async () => {
    const box = await showConstitution();
    const foot = box.querySelector<HTMLElement>('.constitution__updated')!;
    const style = getComputedStyle(foot);
    expect(style.fontSize).toBe('14px');
    expect(style.paddingLeft).toBe('0px');
    // RF-5 (024) · 5.1: la fecha del pie sale con día, nombre del mes y año, como la ficha.
    expect(foot.textContent).toContain('Última modificación: 3 de septiembre de 2026');
    const list = box.querySelector('.constitution__list')!;
    expect(list.compareDocumentPosition(foot) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
