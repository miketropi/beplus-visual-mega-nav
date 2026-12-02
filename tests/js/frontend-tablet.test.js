/**
 * Tablet range (768-1023px) of assets/js/frontend.js: inside the mobile
 * drawer (.beplus-nav-portal) a mega panel opens as an inline accordion and
 * stays in the drawer DOM; outside the drawer the off-canvas is unchanged.
 */

let viewportWidth = 800;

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

function navMarkup(suffix) {
	return `
	<nav class="wp-block-beplus-visual-mega-nav-nav-menu-area">
		<ul class="beplus-nav-menu">
			<li id="menu-item-2${suffix}" class="menu-item has-mega-menu">
				<a href="/shop/">Shop</a>
				<div class="beplus-vmn-mega-panel" data-width="full"><div class="beplus-vmn-mega-panel__inner">
					<a href="/all/">All products</a>
				</div></div>
			</li>
			<li id="menu-item-3${suffix}" class="menu-item has-mega-menu">
				<a href="#">Pages</a>
				<div class="beplus-vmn-mega-panel" data-width="full"><div class="beplus-vmn-mega-panel__inner">
					<a href="/about/">About</a>
				</div></div>
			</li>
		</ul>
	</nav>`;
}

document.body.innerHTML = `
	<header id="site-header">${navMarkup('')}</header>
	<div class="beplus-nav-portal" data-state="open">
		<button class="beplus-nav-portal__close" type="button">Close</button>
		${navMarkup('--portal')}
	</div>
`;
require('../../assets/js/frontend.js');

const portal = document.querySelector('.beplus-nav-portal');
const item = (id) => document.getElementById(id);
const panelOf = (li) => li.querySelector(':scope > .beplus-vmn-mega-panel');
const toggleOf = (li) => li.querySelector(':scope > .beplus-vmn-toggle');
const overlayVisible = () =>
	!!document.querySelector('.beplus-vmn-overlay.is-visible');

function click(el) {
	const e = new MouseEvent('click', { bubbles: true, cancelable: true });
	el.dispatchEvent(e);
	return e;
}

function closeEverything() {
	document.dispatchEvent(
		new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
	);
}

beforeEach(() => {
	viewportWidth = 800;
	portal.setAttribute('data-state', 'open');
	closeEverything();
});

// 1024: the Kitebird header shows the drawer up to 1024px inclusive.
describe.each([768, 800, 1023, 1024])('open drawer at %ipx', (width) => {
	test('toggle opens the panel in place, inside the drawer', () => {
		viewportWidth = width;
		const li = item('menu-item-2--portal');
		const panel = panelOf(li);

		click(toggleOf(li));

		expect(panel.classList.contains('is-open')).toBe(true);
		expect(li.classList.contains('beplus-vmn--open')).toBe(true);
		expect(panel.parentElement).toBe(li);
		expect(portal.contains(panel)).toBe(true);
		expect(toggleOf(li).getAttribute('aria-expanded')).toBe('true');
		expect(overlayVisible()).toBe(false);
	});

	test('toggle again closes the accordion and leaves the panel in place', () => {
		viewportWidth = width;
		const li = item('menu-item-2--portal');

		click(toggleOf(li));
		click(toggleOf(li));

		expect(panelOf(li).classList.contains('is-open')).toBe(false);
		expect(panelOf(li).parentElement).toBe(li);
		expect(toggleOf(li).getAttribute('aria-expanded')).toBe('false');
	});

	test('href="#" label opens its panel inside the drawer, one at a time', () => {
		viewportWidth = width;
		const shop = item('menu-item-2--portal');
		const pages = item('menu-item-3--portal');

		click(toggleOf(shop));
		const e = click(pages.querySelector(':scope > a'));

		expect(e.defaultPrevented).toBe(true);
		expect(panelOf(pages).classList.contains('is-open')).toBe(true);
		expect(portal.contains(panelOf(pages))).toBe(true);
		expect(panelOf(shop).classList.contains('is-open')).toBe(false);
	});
});

test('drawer accordion stays open when focus moves to the next item', () => {
	viewportWidth = 800;
	const shop = item('menu-item-2--portal');
	const pagesLink = item('menu-item-3--portal').querySelector(':scope > a');

	click(toggleOf(shop));
	toggleOf(shop).focus();
	pagesLink.focus();

	expect(panelOf(shop).classList.contains('is-open')).toBe(true);
});

describe('outside the drawer, drawer closed (unchanged behaviour)', () => {
	beforeEach(() => portal.setAttribute('data-state', 'closed'));

	test('tablet off-canvas still moves the panel to body with the overlay', () => {
		viewportWidth = 800;
		const li = item('menu-item-2');
		const panel = panelOf(li);

		click(toggleOf(li));

		expect(panel.parentElement).toBe(document.body);
		expect(overlayVisible()).toBe(true);

		closeEverything();
		expect(panel.parentElement).toBe(li);
		expect(overlayVisible()).toBe(false);
	});

	test.each([767, 1024])('no move to body at %ipx', (width) => {
		viewportWidth = width;
		const li = item('menu-item-2');

		click(toggleOf(li));

		expect(panelOf(li)).not.toBeNull();
		expect(panelOf(li).parentElement).toBe(li);
		expect(overlayVisible()).toBe(false);
	});
});
