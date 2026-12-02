/**
 * Keyboard, hover and ARIA behaviour of assets/js/frontend.js (disclosure pattern).
 *
 * The script is an IIFE that binds document-level listeners, so it is loaded
 * once; the viewport is switched through a matchMedia mock.
 */

let viewportWidth = 1440;

function mediaMatches(query) {
	const min = /min-width:\s*(\d+)px/.exec(query);
	const max = /max-width:\s*(\d+)px/.exec(query);
	return (
		(!min || viewportWidth >= Number(min[1])) &&
		(!max || viewportWidth <= Number(max[1]))
	);
}

window.matchMedia = (query) => ({
	get matches() {
		return mediaMatches(query);
	},
	media: query,
	addEventListener() {},
	removeEventListener() {},
});

const FIXTURE = `
<nav class="is-desktop-only">
	<ul class="beplus-nav-menu">
		<li id="menu-item-1" class="menu-item menu-item-has-children">
			<a href="/">Home</a>
			<ul class="sub-menu">
				<li class="menu-item"><a href="/home-1/">Home 1</a></li>
				<li class="menu-item"><a href="/home-2/">Home 2</a></li>
			</ul>
		</li>
		<li id="menu-item-2" class="menu-item has-mega-menu menu-item-has-children">
			<a href="/shop/">Shop</a>
			<div class="beplus-vmn-mega-panel" data-width="full"><div class="beplus-vmn-mega-panel__inner">
				<a href="/all/">All products</a><a href="/sale/">Sale</a>
			</div></div>
		</li>
		<li id="menu-item-3" class="menu-item has-mega-menu menu-item-has-children">
			<a href="#">Pages</a>
			<div class="beplus-vmn-mega-panel" data-width="full"><div class="beplus-vmn-mega-panel__inner">
				<a href="/about/">About</a><a href="/faq/">FAQ</a>
			</div></div>
		</li>
		<li id="menu-item-4" class="menu-item"><a href="/journal/">Journal</a></li>
	</ul>
</nav>
<a id="outside" href="/outside/">Outside</a>
`;

document.body.innerHTML = FIXTURE;
require('../../assets/js/frontend.js');

const $ = (sel) => document.querySelector(sel);
const li = (n) => $(`#menu-item-${n}`);
const link = (n) => $(`#menu-item-${n} > a`);
const toggle = (n) => $(`#menu-item-${n} > .beplus-vmn-toggle`);
const panel = (n) => $(`#menu-item-${n} > .beplus-vmn-mega-panel, #menu-item-${n} > .sub-menu`);
const isOpen = (n) => panel(n).classList.contains('is-open');

function click(el, detail) {
	const e = new MouseEvent('click', { bubbles: true, cancelable: true, detail });
	el.dispatchEvent(e);
	return e;
}

function key(el, k) {
	const e = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true });
	el.dispatchEvent(e);
	return e;
}

function pointer(type, el, relatedTarget = null) {
	el.dispatchEvent(new MouseEvent(type, { bubbles: false, relatedTarget }));
}

function resetAll() {
	key(document.body, 'Escape');
	document.activeElement?.blur();
}

beforeEach(() => {
	viewportWidth = 1440;
	jest.useRealTimers();
	resetAll();
});

describe('markup set up by frontend.js', () => {
	test('link with a destination keeps its href and gets a separate toggle', () => {
		expect(link(2).getAttribute('href')).toBe('/shop/');
		expect(link(2).hasAttribute('aria-haspopup')).toBe(false);
		expect(link(2).hasAttribute('aria-expanded')).toBe(false);
		expect(toggle(2)).not.toBeNull();
		expect(toggle(2).getAttribute('aria-expanded')).toBe('false');
		expect(toggle(2).hasAttribute('aria-haspopup')).toBe(false);
		expect(li(2).getAttribute('data-beplus-vmn-trigger')).toBe('toggle');
	});

	test('aria-controls points at a real panel id', () => {
		[1, 2].forEach((n) => {
			const id = toggle(n).getAttribute('aria-controls');
			expect(id).toBeTruthy();
			expect(document.getElementById(id)).toBe(panel(n));
		});
		const pagesId = link(3).getAttribute('aria-controls');
		expect(document.getElementById(pagesId)).toBe(panel(3));
	});

	test('href="#" link acts as the disclosure button', () => {
		expect(link(3).getAttribute('role')).toBe('button');
		expect(link(3).getAttribute('aria-expanded')).toBe('false');
		expect(li(3).getAttribute('data-beplus-vmn-trigger')).toBe('link');
	});

	test('plain dropdown parent gets a submenu toggle', () => {
		expect(li(1).hasAttribute('data-beplus-vmn-dropdown')).toBe(true);
		expect(toggle(1).classList.contains('beplus-vmn-toggle--submenu')).toBe(true);
		expect(toggle(1).getAttribute('aria-label')).toBe('Toggle submenu for Home');
		expect(li(4).querySelector('.beplus-vmn-toggle')).toBeNull();
	});
});

describe('desktop keyboard', () => {
	test.each([1, 2])('Enter on toggle %i opens and focuses the first link', (n) => {
		toggle(n).focus();
		click(toggle(n), 0);
		expect(isOpen(n)).toBe(true);
		expect(toggle(n).getAttribute('aria-expanded')).toBe('true');
		expect(panel(n).contains(document.activeElement)).toBe(true);
		expect(document.activeElement).toBe(panel(n).querySelector('a'));
	});

	test('ArrowDown on the Shop toggle opens and focuses the first link', () => {
		toggle(2).focus();
		const e = key(toggle(2), 'ArrowDown');
		expect(e.defaultPrevented).toBe(true);
		expect(isOpen(2)).toBe(true);
		expect(document.activeElement.textContent).toBe('All products');
	});

	test('Enter on href="#" opens without following the hash, focus moves in', () => {
		link(3).focus();
		const e = click(link(3), 0);
		expect(e.defaultPrevented).toBe(true);
		expect(isOpen(3)).toBe(true);
		expect(link(3).getAttribute('aria-expanded')).toBe('true');
		expect(document.activeElement.textContent).toBe('About');
	});

	test('Space on href="#" opens it', () => {
		link(3).focus();
		const e = key(link(3), ' ');
		expect(e.defaultPrevented).toBe(true);
		expect(isOpen(3)).toBe(true);
		expect(document.activeElement.textContent).toBe('About');
	});

	test('Enter on an open toggle closes it and keeps focus on the toggle', () => {
		toggle(2).focus();
		click(toggle(2), 0);
		toggle(2).focus();
		click(toggle(2), 0);
		expect(isOpen(2)).toBe(false);
		expect(document.activeElement).toBe(toggle(2));
	});

	test.each([
		[1, () => toggle(1)],
		[2, () => toggle(2)],
		[3, () => link(3)],
	])('Escape closes item %i and returns focus to its trigger', (n, trigger) => {
		trigger().focus();
		click(trigger(), 0);
		expect(panel(n).contains(document.activeElement)).toBe(true);
		key(document.activeElement, 'Escape');
		expect(isOpen(n)).toBe(false);
		expect(document.activeElement).toBe(trigger());
		expect(trigger().getAttribute('aria-expanded')).toBe('false');
	});

	test('focus leaving the item closes it', () => {
		toggle(2).focus();
		click(toggle(2), 0);
		$('#outside').focus();
		expect(isOpen(2)).toBe(false);
		expect(document.activeElement).toBe($('#outside'));
	});

	test('only one panel is open at a time', () => {
		toggle(2).focus();
		click(toggle(2), 0);
		link(3).focus();
		click(link(3), 0);
		expect(isOpen(3)).toBe(true);
		expect(isOpen(2)).toBe(false);
		expect(toggle(2).getAttribute('aria-expanded')).toBe('false');
	});

	test('click outside closes', () => {
		toggle(2).focus();
		click(toggle(2), 0);
		click($('#outside'), 1);
		expect(isOpen(2)).toBe(false);
	});
});

describe('desktop hover', () => {
	beforeEach(() => jest.useFakeTimers());

	test('hover opens with aria-expanded in sync, unhover closes after a delay', () => {
		pointer('mouseenter', li(2));
		expect(isOpen(2)).toBe(true);
		expect(toggle(2).getAttribute('aria-expanded')).toBe('true');

		pointer('mouseleave', li(2), $('#outside'));
		jest.advanceTimersByTime(100);
		expect(isOpen(2)).toBe(true);
		jest.advanceTimersByTime(150);
		expect(isOpen(2)).toBe(false);
		expect(toggle(2).getAttribute('aria-expanded')).toBe('false');
	});

	test('re-entering within the delay keeps it open (pointer travel into the panel)', () => {
		pointer('mouseenter', li(2));
		pointer('mouseleave', li(2), document.body);
		jest.advanceTimersByTime(120);
		pointer('mouseenter', panel(2));
		jest.advanceTimersByTime(400);
		expect(isOpen(2)).toBe(true);
	});

	test('hovering another item switches panels', () => {
		pointer('mouseenter', li(2));
		pointer('mouseleave', li(2), li(3));
		pointer('mouseenter', li(3));
		expect(isOpen(3)).toBe(true);
		expect(isOpen(2)).toBe(false);
		expect(link(3).getAttribute('aria-expanded')).toBe('true');
	});

	test('hovering the dropdown parent sets aria-expanded on its toggle', () => {
		pointer('mouseenter', li(1));
		expect(isOpen(1)).toBe(true);
		expect(toggle(1).getAttribute('aria-expanded')).toBe('true');
	});

	test('a pointer click on a hover-opened href="#" item pins it open', () => {
		pointer('mouseenter', li(3));
		click(link(3), 1);
		expect(isOpen(3)).toBe(true);
		pointer('mouseleave', li(3), $('#outside'));
		jest.advanceTimersByTime(500);
		expect(isOpen(3)).toBe(true);
	});
});

describe('mobile portal clone and accordion', () => {
	test('a cloned nav gets aria-controls matching its rewritten ids', () => {
		const clone = $('nav').cloneNode(true);
		clone.querySelectorAll('[id]').forEach((el) => {
			el.id = `${el.id}--portal-x`;
		});
		const portal = document.createElement('div');
		portal.className = 'beplus-nav-portal';
		portal.appendChild(clone);
		document.body.appendChild(portal);
		window.beplusVmnReInit(portal);

		const shopToggle = portal.querySelector('#menu-item-2--portal-x > .beplus-vmn-toggle');
		const shopPanel = portal.querySelector('#menu-item-2--portal-x > .beplus-vmn-mega-panel');
		expect(shopToggle.getAttribute('aria-controls')).toBe(shopPanel.id);
		expect(shopPanel.id).toMatch(/--portal-x$/);
		expect(portal.querySelectorAll('#menu-item-2--portal-x > .beplus-vmn-toggle')).toHaveLength(1);
		portal.remove();
	});

	test('accordion toggle opens and closes at 390', () => {
		viewportWidth = 390;
		click(toggle(2), 1);
		expect(isOpen(2)).toBe(true);
		expect(toggle(2).getAttribute('aria-expanded')).toBe('true');
		click(toggle(2), 1);
		expect(isOpen(2)).toBe(false);
	});

	test('href="#" label toggles the accordion with Enter and Space at 390', () => {
		viewportWidth = 390;
		click(link(3), 0);
		expect(isOpen(3)).toBe(true);
		key(link(3), ' ');
		expect(isOpen(3)).toBe(false);
	});

	test('plain dropdown is left to the drawer at 390', () => {
		viewportWidth = 390;
		const e = click(link(1), 1);
		expect(e.defaultPrevented).toBe(false);
		expect(isOpen(1)).toBe(false);
	});
});
