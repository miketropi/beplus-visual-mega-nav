/**
 * Frontend: mega menu interaction & accessibility.
 *
 * Desktop (≥1024px): hover / focus flyout + optional click toggle.
 * Tablet (768–1023px): off-canvas panel sliding from right.
 * Mobile (<768px): accordion inline panels (works in cloned mobile nav portals).
 *
 * Host contract: a navigation element carrying
 * `data-beplus-vmn-compact-mode="accordion"` replaces the tablet off-canvas
 * drawer with inline accordion panels below 1024px, so a host that already
 * renders its own compact drawer never gets a second modal surface. The
 * attribute is per navigation: markup without it keeps the default bands.
 *
 * @package
 */

(function () {
	'use strict';

	const MEGA_ITEMS = '.has-mega-menu';
	const PANEL_CLASS = 'beplus-vmn-mega-panel';
	const OPEN_CLASS = 'is-open';
	const ACCORDION_CLASS = 'beplus-vmn--open';
	const TOGGLE_CLASS = 'beplus-vmn-toggle';
	const ENHANCED_ATTR = 'data-beplus-vmn-enhanced';
	const ARIA_EXPANDED = 'aria-expanded';
	const OVERLAY_CLASS = 'beplus-vmn-overlay';

	/**
	 * Host opt-in: a navigation carrying this attribute owns its own compact
	 * drawer and asks for inline mega panels inside it.
	 */
	const COMPACT_MODE_SELECTOR = '[data-beplus-vmn-compact-mode="accordion"]';

	/** Top-level plain dropdown parents (classic sub-menu, no mega panel). */
	const DROPDOWN_ITEMS =
		'.beplus-nav-menu > li.menu-item-has-children:not(.has-mega-menu)';
	const DROPDOWN_ATTR = 'data-beplus-vmn-dropdown';
	const SUBMENU_CLASS = 'sub-menu';

	/** Every top-level item that discloses a panel (mega panel or sub-menu). */
	const DISCLOSURE_ITEMS = `${MEGA_ITEMS}, [${DROPDOWN_ATTR}]`;

	/** Which control owns aria-expanded on desktop: "toggle" button or "link" (href="#"). */
	const TRIGGER_ATTR = 'data-beplus-vmn-trigger';

	/** Delay before a hover-opened panel closes, so the pointer can travel into it. */
	const HOVER_CLOSE_DELAY = 200;

	const FOCUSABLE =
		'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

	/** Accordion mode — mobile only (<768px). */
	const ACCORDION_MQ = window.matchMedia('(max-width: 767px)');

	/**
	 * Reduced motion — entrance animations are skipped, not shortened. The
	 * query is evaluated on every call so toggling the OS setting while the
	 * page is open takes effect on the next panel open.
	 */
	const prefersReducedMotion = () =>
		window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	/** Entrance easing: cubic-bezier equivalent of the former power2.out ease. */
	const ENTRANCE_EASING = 'cubic-bezier(0.33, 1, 0.68, 1)';

	/** Entrance duration per element, in ms. */
	const ENTRANCE_DURATION = 450;

	/** Stagger step and cap between consecutive elements, in ms. */
	const ENTRANCE_STAGGER = 40;
	const ENTRANCE_STAGGER_MAX = 240;

	/** Running Web Animations entrance per element, so a re-open can cancel it. */
	const entranceAnimations = new WeakMap();

	/**
	 * Whether the Web Animations API is available (Element.animate).
	 *
	 * @return {boolean} True when element.animate() can be used.
	 */
	function supportsWebAnimations() {
		return (
			typeof window.Element !== 'undefined' &&
			typeof window.Element.prototype.animate === 'function'
		);
	}

	/**
	 * Cancel any running entrance animation on the given elements.
	 *
	 * @param {HTMLElement[]} elements Animated elements.
	 */
	function cancelEntranceAnimations(elements) {
		elements.forEach((el) => {
			const animation = entranceAnimations.get(el);
			if (animation) {
				animation.cancel();
				entranceAnimations.delete(el);
			}
		});
	}

	/**
	 * Whether the UI should use inline accordion instead of hover flyout.
	 *
	 * @return {boolean} Whether the viewport is in the accordion breakpoint.
	 */
	function isAccordionMode() {
		return ACCORDION_MQ.matches || isDrawerOpen();
	}

	/**
	 * Whether a mega item sits in a navigation that opted into compact mode.
	 *
	 * @param {Element|null} item The .has-mega-menu element.
	 * @return {boolean} Whether the host owns the compact layout for this item.
	 */
	function usesHostAccordion(item) {
		return !!(item && item.closest(COMPACT_MODE_SELECTOR));
	}

	/**
	 * Whether this item's panel renders inline inside the menu item.
	 *
	 * True at the plugin's own mobile breakpoint and, below 1024px, for every
	 * item inside a host that opted into compact mode. Above 1024px no host has a
	 * compact drawer to nest into, so the desktop flyout is left alone.
	 *
	 * @param {Element|null} item The .has-mega-menu element.
	 * @return {boolean} Whether the panel is inline.
	 */
	function isInlineAccordion(item) {
		return (
			isAccordionMode() || (usesHostAccordion(item) && isOffcanvasMode())
		);
	}

	/**
	 * Whether this item's panel renders as the fixed off-canvas drawer.
	 *
	 * A host that opted into compact mode never gets the drawer.
	 *
	 * @param {Element|null} item The .has-mega-menu element.
	 * @return {boolean} Whether the panel is off-canvas.
	 */
	function isOffcanvasPanel(item) {
		return isOffcanvasMode() && !usesHostAccordion(item);
	}

	/** Off-canvas mode — tablet (768px–1023px). */
	const OFFCANVAS_MQ = window.matchMedia(
		'(min-width: 768px) and (max-width: 1023px)'
	);

	/**
	 * Whether to show the mega panel as a right-to-left off-canvas drawer.
	 *
	 * @return {boolean} Whether the viewport is in the off-canvas breakpoint.
	 */
	function isOffcanvasMode() {
		return OFFCANVAS_MQ.matches && !isDrawerOpen();
	}

	/**
	 * Whether the desktop flyout behaviour (hover / disclosure) applies.
	 *
	 * @return {boolean} True at the desktop breakpoint.
	 */
	function isDesktopMode() {
		return !isAccordionMode() && !isOffcanvasMode();
	}

	/**
	 * Whether a trigger link has no real destination (href="#" or empty).
	 *
	 * @param {HTMLElement|null} link Trigger link.
	 * @return {boolean} True when the link only acts as a button.
	 */
	function isHashLink(link) {
		if (!link) {
			return false;
		}
		const href = link.getAttribute('href');
		return href === null || href === '' || href === '#';
	}

	/**
	 * Get the cached panel element for a mega menu item.
	 *
	 * @param {HTMLElement} item The .has-mega-menu element.
	 * @return {HTMLElement|null} The panel element, or null if not found.
	 */
	function getPanel(item) {
		if (item._snapPanel instanceof HTMLElement) {
			return item._snapPanel;
		}

		const panel = item.hasAttribute(DROPDOWN_ATTR)
			? item.querySelector(`:scope > .${SUBMENU_CLASS}`)
			: item.querySelector(`:scope > .${PANEL_CLASS}`);
		if (panel instanceof HTMLElement) {
			item._snapPanel = panel;
			return panel;
		}

		return null;
	}

	/**
	 * Get the disclosure toggle button of an item (injected or theme provided).
	 *
	 * @param {HTMLElement} item Menu item.
	 * @return {HTMLElement|null} Toggle element, or null.
	 */
	function getToggle(item) {
		return (
			item.querySelector(`:scope > .${TOGGLE_CLASS}`) ||
			item.querySelector(':scope > .nextora-submenu-toggle')
		);
	}

	/**
	 * Get the control that owns the disclosure state and receives focus back.
	 *
	 * Desktop: href="#" links act as the button themselves; otherwise the
	 * visible toggle button. Falls back to the link.
	 *
	 * @param {HTMLElement} item Menu item.
	 * @return {HTMLElement|null} Trigger control.
	 */
	function getTrigger(item) {
		const link = getLink(item);

		if (link && isHashLink(link) && isDesktopMode()) {
			return link;
		}

		const toggle = getToggle(item);

		if (
			toggle instanceof HTMLElement &&
			window.getComputedStyle(toggle).display !== 'none'
		) {
			return toggle;
		}

		return link;
	}

	/**
	 * Keep aria-expanded in sync on every control of an item.
	 *
	 * @param {HTMLElement} item Menu item.
	 * @param {boolean}     open Open state.
	 */
	function setExpanded(item, open) {
		const value = open ? 'true' : 'false';
		const link = getLink(item);
		const toggle = getToggle(item);

		toggle?.setAttribute(ARIA_EXPANDED, value);

		if (link && isHashLink(link)) {
			link.setAttribute(ARIA_EXPANDED, value);
		}
	}

	/**
	 * Move focus to the first focusable element inside a panel.
	 *
	 * @param {HTMLElement|null} panel Panel element.
	 */
	function focusFirstIn(panel) {
		if (!panel) {
			return;
		}

		const first = Array.from(panel.querySelectorAll(FOCUSABLE)).find(
			(el) =>
				el instanceof HTMLElement &&
				window.getComputedStyle(el).visibility !== 'hidden' &&
				window.getComputedStyle(el).display !== 'none'
		);

		if (first instanceof HTMLElement) {
			first.focus();
		}
	}

	/**
	 * Get the cached trigger link for a mega menu item.
	 *
	 * @param {HTMLElement} item The .has-mega-menu element.
	 * @return {HTMLElement|null} The anchor element, or null if not found.
	 */
	function getLink(item) {
		if (item._snapLink instanceof HTMLElement) {
			return item._snapLink;
		}

		const link = item.querySelector(':scope > a');
		if (link instanceof HTMLElement) {
			item._snapLink = link;
			return link;
		}

		return null;
	}

	/**
	 * Position custom-width mega panels horizontally relative to their trigger item or screen.
	 *
	 * @param {HTMLElement} item  The .has-mega-menu li element.
	 * @param {HTMLElement} panel The mega panel element.
	 */
	function positionCustomPanel(item, panel) {
		if (!panel || panel.getAttribute('data-width') !== 'custom') {
			return;
		}

		if (isInlineAccordion(item) || isOffcanvasPanel(item)) {
			panel.style.left = '';
			panel.style.maxWidth = '';
			return;
		}

		const position = panel.getAttribute('data-position') || 'item-left';
		const container =
			panel.offsetParent ||
			item.closest('.wp-block-beplus-visual-mega-nav-beplus-header') ||
			item.closest('.nextora-header-block') ||
			item.closest('.site-header') ||
			item.closest('header') ||
			document.documentElement;

		const containerRect = container.getBoundingClientRect();
		const containerLeft = containerRect.left + (container.clientLeft || 0);
		const viewportWidth =
			document.documentElement.clientWidth || window.innerWidth;

		// Determine base intended width (prefer data attribute, fallback to style/offset)
		const baseWidth =
			parseInt(panel.getAttribute('data-custom-width'), 10) ||
			parseInt(panel.style.width, 10) ||
			panel.offsetWidth ||
			780;

		// Never allow panel width to exceed viewport width minus safe padding (16px left + 16px right)
		const maxAllowedWidth = Math.max(280, viewportWidth - 32);
		const effectiveWidth = Math.min(baseWidth, maxAllowedWidth);

		let left = 0;

		if (position === 'screen-center') {
			// Exactly in the center of the screen
			const screenLeft = (viewportWidth - effectiveWidth) / 2;
			left = screenLeft - containerLeft;
		} else if (position === 'item-center') {
			// Centered with the hovered item
			const itemRect = item.getBoundingClientRect();
			const itemCenter = itemRect.left + itemRect.width / 2;
			const targetLeftScreen = itemCenter - effectiveWidth / 2;
			left = targetLeftScreen - containerLeft;
		} else {
			// Left aligned with the hovered item (current default)
			const itemRect = item.getBoundingClientRect();
			left = itemRect.left - containerLeft;
		}

		// Calculate min and max allowed left in container coordinates to keep panel strictly within [16, viewportWidth - 16]
		const minLeft = 16 - containerLeft;
		const maxLeft = viewportWidth - 16 - effectiveWidth - containerLeft;

		left = Math.max(minLeft, Math.min(left, maxLeft));

		panel.style.boxSizing = 'border-box';
		panel.style.maxWidth = `${Math.floor(effectiveWidth)}px`;
		panel.style.left = `${Math.round(left)}px`;
		panel.style.right = 'auto';
	}

	/** Mobile drawer root (blocks/beplus-header clone-to-body portal). */
	const DRAWER_SELECTOR = '.beplus-nav-portal';

	/**
	 * Whether an element lives inside the mobile drawer. There the tablet
	 * range uses the inline accordion, not the right-docked off-canvas.
	 *
	 * @param {HTMLElement} el Element to test.
	 * @return {boolean} True when inside the drawer.
	 */
	function isInDrawer(el) {
		return !!el && !!el.closest(DRAWER_SELECTOR);
	}

	/**
	 * Whether the mobile drawer is open. While it is (a modal dialog, at
	 * whatever width the header breakpoint allows, e.g. up to 1024px) its
	 * mega items use the accordion.
	 *
	 * @return {boolean} True when an open drawer exists.
	 */
	function isDrawerOpen() {
		return !!document.querySelector(
			`${DRAWER_SELECTOR}[data-state="open"]`
		);
	}

	/*
	 * The page's own inline overflow is captured once, before the first off-canvas
	 * panel locks scrolling, and restored exactly as it was. Assigning an empty
	 * string instead would discard a value another script had already set — and
	 * would leave this plugin owning a lock it never released.
	 */
	let bodyOverflowBeforeLock = null;

	/**
	 * Lock page scroll for an off-canvas panel.
	 */
	function lockBodyScroll() {
		if (null === bodyOverflowBeforeLock) {
			bodyOverflowBeforeLock = document.body.style.overflow;
		}

		document.body.style.overflow = 'hidden';
	}

	/**
	 * Release the off-canvas scroll lock, restoring the page's own inline value.
	 *
	 * Safe to call when no lock is held, so every close path can call it.
	 */
	function releaseBodyScroll() {
		if (null === bodyOverflowBeforeLock) {
			return;
		}

		document.body.style.overflow = bodyOverflowBeforeLock;
		bodyOverflowBeforeLock = null;
	}

	/**
	 * Get or create the backdrop overlay used in off-canvas mode.
	 *
	 * A navigation that opted into compact mode never reaches this: its panels are
	 * inline, so no overlay element is created for it at all.
	 *
	 * @return {HTMLElement} The overlay element.
	 */
	function getOrCreateOverlay() {
		let overlay = document.querySelector(`.${OVERLAY_CLASS}`);
		if (!overlay) {
			overlay = document.createElement('div');
			overlay.className = OVERLAY_CLASS;
			overlay.setAttribute('aria-hidden', 'true');
			document.body.appendChild(overlay);
			overlay.addEventListener('click', closeAll);
		}
		return overlay;
	}

	/**
	 * Show the off-canvas backdrop overlay.
	 */
	function showOverlay() {
		// The drawer is its own backdrop; an overlay would cover it.
		if (
			document.querySelector(
				`${DRAWER_SELECTOR} .${PANEL_CLASS}.${OPEN_CLASS}`
			)
		) {
			return;
		}

		getOrCreateOverlay().classList.add('is-visible');
	}

	/**
	 * Hide the backdrop overlay and release the page scroll lock.
	 */
	function hideOverlay() {
		const overlay = document.querySelector(`.${OVERLAY_CLASS}`);
		if (overlay) {
			overlay.classList.remove('is-visible');
		}
		releaseBodyScroll();
	}

	/**
	 * Helper to get only content animation elements (headings, images, buttons, paragraphs) inside a mega panel.
	 * Strictly excludes beplus menu lists and tab buttons so their CSS animations are completely untouched.
	 *
	 * @param {HTMLElement} panel Mega panel element.
	 * @return {HTMLElement[]} Array of animation elements.
	 */
	function getMegaPanelAnimationElements(panel) {
		if (!panel) return [];
		return Array.from(
			panel.querySelectorAll(
				'[class*="animation-"], [data-nextora-scroll-reveal]'
			)
		).filter((el) => {
			if (
				el.classList.contains('beplus-vmn-menu-list') ||
				el.classList.contains('beplus-vmn-menu-item') ||
				el.classList.contains('beplus-vmn-menu-list__item') ||
				el.classList.contains('beplus-vmn-tab-container') ||
				el.classList.contains('beplus-vmn-tab-container__tab') ||
				el.classList.contains('nextora-event--template4') ||
				el.classList.contains('nextora-event-compact__item') ||
				el.closest('.beplus-vmn-menu-list') ||
				el.closest('.beplus-vmn-tab-container__tablist') ||
				el.closest('.nextora-event--template4')
			) {
				return false;
			}
			if (
				el.closest(
					'.nextora-box-icon[data-nextora-scroll-reveal-style="sequential"], .nextora-blog-list-carousel[data-nextora-scroll-reveal-style="sequential"]'
				)
			) {
				return false;
			}
			const cls = el.className || '';
			const hasAnimClass =
				typeof cls === 'string' &&
				/(?:^|\s)animation-(?:fade|zoom|slide|bounce|flip|rotate)/.test(
					cls
				);
			const hasReveal = el.hasAttribute('data-nextora-scroll-reveal');
			return hasAnimClass || hasReveal;
		});
	}

	/**
	 * Play fast, synchronized entrance animation for elements with animation-* classes inside a mega panel.
	 * Eliminates page-scroll delays and prevents blank white waiting states.
	 *
	 * @param {HTMLElement} panel Mega panel element.
	 */
	function playMegaPanelAnimationClasses(panel) {
		if (!panel) return;

		const animElements = getMegaPanelAnimationElements(panel);
		if (!animElements.length) return;

		/*
		 * Reduced motion is a complete static mode: the entrance is skipped rather
		 * than shortened, and every animated element is normalised to the state the
		 * animation would have settled on, so nothing is left faded, offset or
		 * scaled. Browsers without the Web Animations API take the same path.
		 */
		cancelEntranceAnimations(animElements);
		if (!supportsWebAnimations() || prefersReducedMotion()) {
			animElements.forEach((el) => {
				el.setAttribute('data-nextora-scroll-animation-init', '1');
				el.classList.remove('nextora-scroll-animation--pending');
				el.classList.add('nextora-scroll-animation--ready');
				el.style.opacity = '1';
				el.style.transform = 'none';
			});
			return;
		}

		animElements.forEach((el, index) => {
			el.setAttribute('data-nextora-scroll-animation-init', '1');
			el.classList.remove('nextora-scroll-animation--pending');
			el.classList.add('nextora-scroll-animation--ready');

			let fromY = 14;
			let fromX = 0;
			let fromScale = 1;
			const cls = el.className || '';
			if (cls.includes('animation-fade-in-down')) fromY = -14;
			else if (cls.includes('animation-fade-in-up')) fromY = 14;
			else if (cls.includes('animation-fade-in-left')) fromX = -14;
			else if (cls.includes('animation-fade-in-right')) fromX = 14;
			else if (cls.includes('animation-zoom-in')) fromScale = 0.94;
			else if (cls.includes('animation-zoom-out')) fromScale = 1.06;

			// Instant staggered start matching menu list speed (0ms, 40ms, 80ms ... 240ms).
			const delay = Math.min(
				index * ENTRANCE_STAGGER,
				ENTRANCE_STAGGER_MAX
			);

			/*
			 * The settled state lives in inline style (opacity 1, no transform), so
			 * it holds after the animation ends or is cancelled. fill: 'backwards'
			 * applies the start frame during the stagger delay, so items do not
			 * flash in before their turn.
			 */
			el.style.opacity = '1';
			el.style.transform = '';
			el.style.translate = '';
			el.style.scale = '';

			const animation = el.animate(
				[
					{
						opacity: 0,
						transform: `translate(${fromX}px, ${fromY}px) scale(${fromScale})`,
					},
					{
						opacity: 1,
						transform: 'translate(0px, 0px) scale(1)',
					},
				],
				{
					duration: ENTRANCE_DURATION,
					delay,
					easing: ENTRANCE_EASING,
					fill: 'backwards',
				}
			);
			entranceAnimations.set(el, animation);
			animation.onfinish = () => {
				if (entranceAnimations.get(el) === animation) {
					entranceAnimations.delete(el);
				}
			};
		});
	}

	/**
	 * Trigger / restart sequential entrance animations for all animated lists within a panel.
	 *
	 * @param {HTMLElement|null} panel Mega panel element.
	 */
	function triggerListAnimations(panel) {
		if (!panel) return;
		const lists = panel.querySelectorAll(
			'.beplus-vmn-menu-list--animation-sequential, .beplus-vmn-menu-list--animation-default, .beplus-vmn-tab-container--animation-sequential, .beplus-vmn-tab-container--animation-default, .nextora-event--animation-sequential, .nextora-event--animation-default, .nextora-box-icon[data-nextora-scroll-reveal-style="sequential"], .nextora-blog-list-carousel[data-nextora-scroll-reveal-style="sequential"]'
		);
		lists.forEach((list) => {
			list.classList.remove('is-animating');
			// Force DOM reflow so browser restarts the staggered animation cleanly
			void list.offsetWidth;
			list.classList.add('is-animating');
		});

		// Trigger fast synchronized animation for all animated content elements inside panel
		playMegaPanelAnimationClasses(panel);
	}

	/**
	 * Reset sequential animation state when leaving or closing a mega panel.
	 *
	 * @param {HTMLElement|null} panel Mega panel element.
	 */
	function resetListAnimations(panel) {
		if (!panel) return;
		const lists = panel.querySelectorAll(
			'.beplus-vmn-menu-list--animation-sequential, .beplus-vmn-menu-list--animation-default, .beplus-vmn-tab-container--animation-sequential, .beplus-vmn-tab-container--animation-default, .nextora-event--animation-sequential, .nextora-event--animation-default, .nextora-box-icon[data-nextora-scroll-reveal-style="sequential"], .nextora-blog-list-carousel[data-nextora-scroll-reveal-style="sequential"]'
		);
		lists.forEach((list) => {
			list.classList.remove('is-animating');
		});

		const animElements = getMegaPanelAnimationElements(panel);
		cancelEntranceAnimations(animElements);

		animElements.forEach((el) => {
			el.setAttribute('data-nextora-scroll-animation-init', '1');
			el.classList.remove('nextora-scroll-animation--pending');
			el.classList.add('nextora-scroll-animation--ready');
			el.style.opacity = '';
			el.style.transform = '';
		});
	}

	/**
	 * Observe animated menu lists and tab containers for entrance reveal on scroll.
	 *
	 * @param {HTMLElement|Document} root Root to scan.
	 */
	function initAnimatedLists(root) {
		const scope = root || document;
		const lists = scope.querySelectorAll(
			'.beplus-vmn-menu-list--animation-sequential, .beplus-vmn-menu-list--animation-default, .beplus-vmn-tab-container--animation-sequential, .beplus-vmn-tab-container--animation-default, .nextora-event--animation-sequential, .nextora-event--animation-default'
		);
		if (!lists.length) {
			return;
		}

		if (!('IntersectionObserver' in window)) {
			lists.forEach((list) => list.classList.add('is-animated'));
			return;
		}

		const observer = new IntersectionObserver(
			(entries) => {
				entries.forEach((entry) => {
					if (entry.isIntersecting) {
						entry.target.classList.add('is-animated');
						observer.unobserve(entry.target);
					}
				});
			},
			{ threshold: 0.1 }
		);

		lists.forEach((list) => {
			if (!list.closest(MEGA_ITEMS)) {
				observer.observe(list);
			}
		});
	}

	/**
	 * Synchronizes active/current menu item state based on window.location.
	 * Supports relative paths, absolute URLs, query parameters (e.g. ?theme=pumori), and hash anchors.
	 */
	function syncActiveMenuItems() {
		const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
		const currentParams = new URLSearchParams(window.location.search);
		const currentTheme = currentParams.get('theme');

		document.querySelectorAll('.beplus-vmn-menu-list').forEach((list) => {
			const items = list.querySelectorAll(
				'.beplus-vmn-menu-item, .beplus-vmn-menu-list__item'
			);
			let bestItem = null;
			let bestScore = -1;

			items.forEach((item) => {
				const link = item.querySelector(
					'.beplus-vmn-menu-item__link, .beplus-vmn-menu-list__link'
				);
				if (!link) {
					return;
				}

				const href = link.getAttribute('href');
				if (!href || href === '#') {
					return;
				}

				try {
					const targetUrl = new URL(href, window.location.origin);
					const targetPath =
						targetUrl.pathname.replace(/\/+$/, '') || '/';
					const targetParams = new URLSearchParams(targetUrl.search);
					const targetTheme = targetParams.get('theme');

					if (targetPath !== currentPath) {
						return;
					}

					let score = 1;
					let paramsMatch = true;

					targetParams.forEach((val, key) => {
						if (currentParams.get(key) !== val) {
							paramsMatch = false;
						} else {
							score += 2;
						}
					});

					if (!paramsMatch) {
						return;
					}

					// If target has NO theme param, but current URL has a theme param
					if (!targetTheme && currentTheme) {
						return;
					}

					if (score > bestScore) {
						bestScore = score;
						bestItem = item;
					}
				} catch {
					// Ignore invalid URLs
				}
			});

			if (bestItem) {
				items.forEach((item) => {
					if (item !== bestItem) {
						item.classList.remove(
							'is-current',
							'current-menu-item',
							'current_page_item'
						);
						const otherLink = item.querySelector('a');
						otherLink?.removeAttribute('aria-current');
					}
				});
				bestItem.classList.add('is-current', 'current-menu-item');
				const bestLink = bestItem.querySelector('a');
				bestLink?.setAttribute('aria-current', 'page');
			}
		});
	}

	/**
	 * Initialize mega menu interactions.
	 */
	function init() {
		initAnimatedLists(document);
		syncActiveMenuItems();

		if (
			!document.querySelector(MEGA_ITEMS) &&
			!document.querySelector(DROPDOWN_ITEMS)
		) {
			return;
		}

		enhanceItems(document);
		observeNavClones();
		bindDelegatedEvents();

		window.addEventListener('popstate', syncActiveMenuItems);

		ACCORDION_MQ.addEventListener('change', () => {
			closeAll();
			document.querySelectorAll(`[${ENHANCED_ATTR}]`).forEach((item) => {
				item.removeAttribute(ENHANCED_ATTR);
			});
			enhanceItems(document);
		});

		OFFCANVAS_MQ.addEventListener('change', () => {
			closeAll();
		});

		function repositionAll() {
			if (isAccordionMode() || isOffcanvasMode()) {
				return;
			}
			document.querySelectorAll(MEGA_ITEMS).forEach((item) => {
				if (item instanceof HTMLElement) {
					const panel = getPanel(item);
					if (
						panel &&
						panel.getAttribute('data-width') === 'custom'
					) {
						positionCustomPanel(item, panel);
					}
				}
			});
		}

		window.addEventListener('resize', repositionAll);
		window.addEventListener('load', repositionAll);
		if (document.fonts && document.fonts.ready) {
			document.fonts.ready.then(repositionAll);
		}

		// If user was already hovering on an item before JS finished initializing, open it as a hover panel
		if (isDesktopMode()) {
			document.querySelectorAll(DISCLOSURE_ITEMS).forEach((item) => {
				if (item instanceof HTMLElement && item.matches(':hover')) {
					handleItemPointerEnter(item);
				}
			});
		}
	}

	/**
	 * Enhance mega menu items inside a root node (document or portal mount).
	 *
	 * @param {HTMLElement|Document} root Root to scan.
	 */
	function enhanceItems(root) {
		initAnimatedLists(root);

		root.querySelectorAll(DROPDOWN_ITEMS).forEach((item) => {
			if (item.querySelector(`:scope > .${SUBMENU_CLASS}`)) {
				item.setAttribute(DROPDOWN_ATTR, 'true');
			}
		});

		root.querySelectorAll(DISCLOSURE_ITEMS).forEach((item) => {
			if (!(item instanceof HTMLElement)) {
				return;
			}

			// Deep clones (mobile portal) copy the attribute but not the cached
			// refs, and their ids are rewritten: set them up again.
			if (item.hasAttribute(ENHANCED_ATTR) && item._snapPanel) {
				return;
			}

			setupItem(item);

			const panel = getPanel(item);
			if (panel && panel.classList.contains(PANEL_CLASS)) {
				if (panel.getAttribute('data-width') === 'custom') {
					positionCustomPanel(item, panel);
				}

				// Pre-mark all animated content elements inside mega panel as initialized so they are never hidden by CSS
				getMegaPanelAnimationElements(panel).forEach((el) => {
					el.setAttribute('data-nextora-scroll-animation-init', '1');
					el.classList.remove('nextora-scroll-animation--pending');
					el.classList.add('nextora-scroll-animation--ready');
				});
			}

			item.setAttribute(ENHANCED_ATTR, 'true');
		});
	}

	/**
	 * Watch for nav clones (e.g. Nextora mobile portal) and enhance them.
	 */
	function observeNavClones() {
		const mounts = document.querySelectorAll(
			'[data-nextora-nav-portal-mount], [data-nextora-nav-source-panel]'
		);

		if (!mounts.length) {
			return;
		}

		mounts.forEach((mount) => {
			if (!(mount instanceof HTMLElement)) {
				return;
			}

			enhanceItems(mount);

			const observer = new MutationObserver(() => {
				enhanceItems(mount);
			});

			observer.observe(mount, { childList: true, subtree: true });
		});
	}

	/** Track currently hovered mega menu item to prevent redundant animation triggers on child elements */
	let currentHoveredMegaItem = null;

	/**
	 * Global delegated handlers — survive DOM clones and dynamic inserts.
	 */
	function bindDelegatedEvents() {
		document.addEventListener('keydown', (e) => {
			if (e.key === 'Escape') {
				// closePanel() hands focus back to the trigger when it was inside a panel.
				closeAll();
				return;
			}

			handleTriggerKeydown(e);
		});

		document.addEventListener(
			'click',
			(e) => {
				const target = e.target;

				if (!(target instanceof Element)) {
					return;
				}

				// Nextora mobile accordion toggle on mega items (capture before theme handler).
				const nextoraToggle = target.closest('.nextora-submenu-toggle');
				if (nextoraToggle) {
					const megaItem = nextoraToggle.closest(MEGA_ITEMS);
					if (
						megaItem instanceof HTMLElement &&
						(isInlineAccordion(megaItem) ||
							isOffcanvasPanel(megaItem))
					) {
						e.preventDefault();
						e.stopImmediatePropagation();
						toggleAccordion(megaItem, nextoraToggle);
						return;
					}
				}

				const snapToggle = target.closest(`.${TOGGLE_CLASS}`);
				if (snapToggle) {
					const megaItem = snapToggle.closest(DISCLOSURE_ITEMS);
					if (megaItem instanceof HTMLElement) {
						e.preventDefault();
						e.stopPropagation();
						if (isDesktopMode()) {
							// detail === 0: activated with Enter / Space, not a pointer.
							activateDesktopItem(megaItem, e.detail === 0);
						} else {
							toggleAccordion(megaItem, snapToggle);
						}
						return;
					}
				}

				const link = target.closest('a');
				const linkItem = link?.parentElement;
				if (
					linkItem instanceof HTMLElement &&
					linkItem.matches(DISCLOSURE_ITEMS) &&
					getLink(linkItem) === link
				) {
					const panel = getPanel(linkItem);

					if (panel) {
						handleLinkClick(e, linkItem, panel, link);
						return;
					}
				}

				if (
					!target.closest(DISCLOSURE_ITEMS) &&
					!target.closest(`.${PANEL_CLASS}`)
				) {
					closeAll();
				}
			},
			true
		);

		document.addEventListener(
			'focusout',
			(e) => {
				// Accordions (below 768px and inside the drawer) stay open on blur.
				if (
					isAccordionMode() ||
					(e.target instanceof HTMLElement && isInDrawer(e.target))
				) {
					return;
				}

				const related = e.relatedTarget;
				const origin = e.target;
				if (!(related instanceof Node) || !(origin instanceof Node)) {
					return;
				}

				document.querySelectorAll(DISCLOSURE_ITEMS).forEach((item) => {
					if (!(item instanceof HTMLElement)) {
						return;
					}

					/*
					 * An inline panel is toggled, not hovered: it stays open until its
					 * own control closes it. A host that opted into compact mode keeps
					 * that behaviour inside its drawer even though the viewport is still
					 * in the off-canvas band.
					 */
					if (isInlineAccordion(item) || isOffcanvasPanel(item)) {
						return;
					}

					if (item.contains(related)) {
						return;
					}

					const panel = getPanel(item);

					// Only the item that is losing focus may close.
					if (!item.contains(origin) && !panel?.contains(origin)) {
						return;
					}

					if (item.contains(related) || panel?.contains(related)) {
						return;
					}

					const link = getLink(item);

					if (panel?.classList.contains(OPEN_CLASS) && link) {
						closePanel(panel, link, item);
					}
				});
			},
			true
		);

		document.addEventListener(
			'mouseenter',
			(e) => {
				if (!isDesktopMode()) {
					return;
				}

				const target = e.target;
				if (!(target instanceof Element)) {
					return;
				}

				/*
				 * The breakpoint can move while the pointer stays put: an item that is
				 * inline now was not the animation's flyout, so drop the stale handle.
				 */
				if (
					currentHoveredMegaItem &&
					(isInlineAccordion(currentHoveredMegaItem) ||
						isOffcanvasPanel(currentHoveredMegaItem))
				) {
					const prevPanel = getPanel(currentHoveredMegaItem);
					if (prevPanel) {
						resetListAnimations(prevPanel);
					}
					currentHoveredMegaItem = null;
				}

				const megaItem = target.closest(DISCLOSURE_ITEMS);
				if (megaItem instanceof HTMLElement) {
					handleItemPointerEnter(megaItem);
					return;
				}

				// Hovering a plain sibling (e.g. a simple link) closes open panels at once.
				if (
					target.matches('li') &&
					target.parentElement?.querySelector(
						`:scope > :is(${DISCLOSURE_ITEMS})`
					)
				) {
					closeAll();
				}
			},
			true
		);

		document.addEventListener(
			'mouseleave',
			(e) => {
				if (!isDesktopMode()) {
					return;
				}

				/*
				 * The breakpoint can move while the pointer stays put: an item that is
				 * inline now was not the animation's flyout, so drop the stale handle.
				 */
				if (
					currentHoveredMegaItem &&
					(isInlineAccordion(currentHoveredMegaItem) ||
						isOffcanvasPanel(currentHoveredMegaItem))
				) {
					currentHoveredMegaItem = null;
				}

				const target = e.target;
				if (
					!(target instanceof HTMLElement) ||
					!target.matches(DISCLOSURE_ITEMS)
				) {
					return;
				}

				const related = e.relatedTarget;
				if (related instanceof Node && target.contains(related)) {
					return;
				}

				if (currentHoveredMegaItem === target) {
					currentHoveredMegaItem = null;
				}

				scheduleHoverClose(target);
			},
			true
		);
	}

	/**
	 * Pointer entered a top-level item (or its panel): open it, close the others.
	 *
	 * @param {HTMLElement} item Menu item.
	 */
	function handleItemPointerEnter(item) {
		clearTimeout(item._beplusVmnCloseTimer);
		item._beplusVmnCloseTimer = null;

		if (item === currentHoveredMegaItem) {
			return;
		}

		currentHoveredMegaItem = item;
		closeAllExcept(item);

		const panel = getPanel(item);
		const link = getLink(item);

		if (panel && link && !panel.classList.contains(OPEN_CLASS)) {
			openPanel(panel, link, item);
			item._beplusVmnHoverOpen = true;
		}
	}

	/**
	 * Close a hover-opened panel after a short delay (cancelled on re-enter).
	 *
	 * @param {HTMLElement} item Menu item.
	 */
	function scheduleHoverClose(item) {
		clearTimeout(item._beplusVmnCloseTimer);

		item._beplusVmnCloseTimer = setTimeout(() => {
			item._beplusVmnCloseTimer = null;

			const panel = getPanel(item);
			const link = getLink(item);

			if (
				!item._beplusVmnHoverOpen ||
				!panel ||
				!link ||
				!panel.classList.contains(OPEN_CLASS)
			) {
				return;
			}

			// Keep it open while the keyboard user is working inside the panel.
			if (panel.contains(document.activeElement)) {
				return;
			}

			closePanel(panel, link, item);
		}, HOVER_CLOSE_DELAY);
	}

	/**
	 * Keyboard support on top-level triggers (toggle button or href="#" link).
	 *
	 * Enter / Space on a button fire a click (handled in the click listener).
	 * Space on an href="#" link and ArrowDown on any trigger are handled here.
	 *
	 * @param {KeyboardEvent} e Keydown event.
	 */
	function handleTriggerKeydown(e) {
		const target = e.target;

		if (
			!(target instanceof HTMLElement) ||
			e.altKey ||
			e.ctrlKey ||
			e.metaKey
		) {
			return;
		}

		const item = target.parentElement;
		if (!(item instanceof HTMLElement) || !item.matches(DISCLOSURE_ITEMS)) {
			return;
		}

		const link = getLink(item);
		const toggle = getToggle(item);

		if (target !== link && target !== toggle) {
			return;
		}

		if (e.key === ' ' && target === link && isHashLink(link)) {
			e.preventDefault();

			if (isDesktopMode()) {
				activateDesktopItem(item, true);
			} else if (!item.hasAttribute(DROPDOWN_ATTR)) {
				toggleAccordion(item, toggle);
			}
			return;
		}

		if (e.key === 'ArrowDown' && isDesktopMode()) {
			e.preventDefault();

			const panel = getPanel(item);
			if (!panel || !link) {
				return;
			}

			if (!panel.classList.contains(OPEN_CLASS)) {
				closeAllExcept(item);
				openPanel(panel, link, item);
			}

			item._beplusVmnHoverOpen = false;
			focusFirstIn(panel);
		}
	}

	/**
	 * Desktop activation of a trigger (click, Enter or Space).
	 *
	 * @param {HTMLElement} item         Menu item.
	 * @param {boolean}     fromKeyboard Whether a key (not a pointer) activated it.
	 */
	function activateDesktopItem(item, fromKeyboard) {
		const panel = getPanel(item);
		const link = getLink(item);

		if (!panel || !link) {
			return;
		}

		if (panel.classList.contains(OPEN_CLASS)) {
			// A click on a hover-opened panel pins it instead of closing it.
			if (item._beplusVmnHoverOpen) {
				item._beplusVmnHoverOpen = false;
				if (fromKeyboard) {
					focusFirstIn(panel);
				}
				return;
			}

			closePanel(panel, link, item);
			return;
		}

		closeAll();
		openPanel(panel, link, item);

		if (fromKeyboard) {
			focusFirstIn(panel);
		}
	}

	/**
	 * Close all open mega panels except the given item.
	 *
	 * @param {HTMLElement} keepItem Menu item to keep open.
	 */
	function closeAllExcept(keepItem) {
		document.querySelectorAll(DISCLOSURE_ITEMS).forEach((item) => {
			if (item === keepItem || !(item instanceof HTMLElement)) {
				return;
			}

			const panel = getPanel(item);
			const link = getLink(item);

			if (panel) {
				resetListAnimations(panel);
			}

			if (panel?.classList.contains(OPEN_CLASS) && link) {
				closePanel(panel, link, item);
			}
		});
	}

	/**
	 * Set up a single top-level item (disclosure ARIA + toggle injection).
	 *
	 * @param {HTMLElement} item The li.has-mega-menu or dropdown parent element.
	 */
	function setupItem(item) {
		const isDropdown = item.hasAttribute(DROPDOWN_ATTR);
		const link = item.querySelector(':scope > a');
		const panel = isDropdown
			? item.querySelector(`:scope > .${SUBMENU_CLASS}`)
			: item.querySelector(`:scope > .${PANEL_CLASS}`);

		if (!link || !panel) {
			return;
		}

		item._snapPanel = panel;
		item._snapLink = link;

		const panelId =
			panel.id ||
			(isDropdown ? 'beplus-vmn-submenu-' : 'snap-mega-panel-') +
				(item.id || Math.random().toString(36).slice(2, 8));

		panel.id = panelId;

		// Disclosure pattern: aria-expanded + aria-controls on the control,
		// no aria-haspopup (that implies role="menu").
		link.removeAttribute('aria-haspopup');

		if (isHashLink(link)) {
			// No destination: the link itself is the disclosure button.
			link.setAttribute('role', 'button');
			link.setAttribute(ARIA_EXPANDED, 'false');
			link.setAttribute('aria-controls', panelId);
			item.setAttribute(TRIGGER_ATTR, 'link');
		} else {
			// Real destination: Enter on the link navigates, the toggle discloses.
			link.removeAttribute(ARIA_EXPANDED);
			link.removeAttribute('aria-controls');
			item.setAttribute(TRIGGER_ATTR, 'toggle');
		}

		maybeInjectToggle(item, link);

		const toggle = getToggle(item);
		if (toggle) {
			toggle.removeAttribute('aria-haspopup');
			toggle.setAttribute('aria-controls', panelId);
		}

		setExpanded(item, panel.classList.contains(OPEN_CLASS));
	}

	/**
	 * Inject the disclosure toggle when the theme does not provide one.
	 *
	 * @param {HTMLElement} item Menu item.
	 * @param {HTMLElement} link Trigger link.
	 */
	function maybeInjectToggle(item, link) {
		if (getToggle(item)) {
			return;
		}

		const isDropdown = item.hasAttribute(DROPDOWN_ATTR);
		const toggle = document.createElement('button');
		toggle.type = 'button';
		toggle.className = isDropdown
			? `${TOGGLE_CLASS} ${TOGGLE_CLASS}--submenu`
			: TOGGLE_CLASS;
		toggle.setAttribute('aria-expanded', 'false');

		const label = link.textContent?.trim() || '';
		const kind = isDropdown ? 'submenu' : 'mega menu';
		toggle.setAttribute(
			'aria-label',
			label ? `Toggle ${kind} for ${label}` : `Toggle ${kind}`
		);

		toggle.innerHTML =
			'<span class="beplus-vmn-toggle__icon" aria-hidden="true">' +
			'<svg viewBox="0 0 12 8" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
			'<path d="M1.5 1.75 6 6.25l4.5-4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>' +
			'</svg></span>';

		link.insertAdjacentElement('afterend', toggle);
	}

	/**
	 * Handle top-level link clicks.
	 *
	 * @param {Event}       e     Click event.
	 * @param {HTMLElement} item  Menu item.
	 * @param {HTMLElement} panel Mega panel.
	 * @param {HTMLElement} link  Trigger link.
	 */
	function handleLinkClick(e, item, panel, link) {
		if (isDesktopMode()) {
			if (!isHashLink(link)) {
				return;
			}

			e.preventDefault();
			// detail === 0: activated with Enter, not a pointer.
			activateDesktopItem(item, e.detail === 0);
			return;
		}

		// Plain dropdowns keep the theme / drawer behaviour below desktop.
		if (item.hasAttribute(DROPDOWN_ATTR)) {
			return;
		}

		// Accordion / off-canvas: link navigates; panel opens via toggle button only.
		if (isHashLink(link)) {
			e.preventDefault();
			toggleAccordion(item, getToggle(item));
		}
	}

	/**
	 * Toggle mobile/tablet accordion panel.
	 *
	 * @param {HTMLElement}      item   Menu item.
	 * @param {HTMLElement|null} toggle Toggle control, if any.
	 */
	function toggleAccordion(item, toggle) {
		if (item.hasAttribute(DROPDOWN_ATTR)) {
			return;
		}

		const panel = getPanel(item);
		const link = getLink(item);

		if (!panel || !link) {
			return;
		}

		const isOpen = item.classList.contains(ACCORDION_CLASS);

		closeSiblingAccordions(item);

		if (isOpen) {
			closePanel(panel, link, item);
		} else {
			openPanel(panel, link, item);
		}

		if (toggle) {
			toggle.setAttribute(ARIA_EXPANDED, isOpen ? 'false' : 'true');
		}
	}

	/**
	 * Close other open accordions at the same menu level.
	 *
	 * @param {HTMLElement} item Current item.
	 */
	function closeSiblingAccordions(item) {
		const parent = item.parentElement;

		if (!parent) {
			return;
		}

		parent
			.querySelectorAll(`:scope > ${MEGA_ITEMS}.${ACCORDION_CLASS}`)
			.forEach((sibling) => {
				if (sibling === item || !(sibling instanceof HTMLElement)) {
					return;
				}

				const panel = getPanel(sibling);
				const link = getLink(sibling);
				const toggle = getToggle(sibling);

				if (panel && link) {
					closePanel(panel, link, sibling);
				}

				toggle?.setAttribute(ARIA_EXPANDED, 'false');
			});
	}

	/**
	 * Open a panel.
	 *
	 * @param {HTMLElement} panel Panel element.
	 * @param {HTMLElement} link  Trigger link.
	 * @param {HTMLElement} item  Menu item.
	 */
	function openPanel(panel, link, item) {
		positionCustomPanel(item, panel);
		panel.classList.add(OPEN_CLASS);
		item.classList.add(ACCORDION_CLASS);
		setExpanded(item, true);
		triggerListAnimations(panel);

		/*
		 * Only a standalone off-canvas panel takes over the page. An item inside a
		 * host that opted into compact mode stays in its own drawer, so it never
		 * portals, never paints an overlay and never touches body scroll.
		 */
		if (isOffcanvasPanel(item) && panel.classList.contains(PANEL_CLASS)) {
			portalToBody(panel);
			showOverlay();
			lockBodyScroll();
		}
	}

	/**
	 * Close a single panel.
	 *
	 * @param {HTMLElement} panel Panel element.
	 * @param {HTMLElement} link  Trigger link.
	 * @param {HTMLElement} item  Menu item.
	 */
	function closePanel(panel, link, item) {
		const active = document.activeElement;
		const focusWasInPanel =
			active instanceof HTMLElement && panel.contains(active);

		panel.classList.remove(OPEN_CLASS);
		item.classList.remove(ACCORDION_CLASS);
		item._beplusVmnHoverOpen = false;
		clearTimeout(item._beplusVmnCloseTimer);
		item._beplusVmnCloseTimer = null;
		setExpanded(item, false);
		resetListAnimations(panel);

		if (isInlineAccordion(item) || isOffcanvasPanel(item)) {
			panel.style.left = '';
			panel.style.maxWidth = '';
		}

		/*
		 * A portaled panel has to come home even when the breakpoint already left the
		 * off-canvas band, and the chrome it claimed is released with it.
		 */
		if (restoreFromBody(panel) || isOffcanvasPanel(item)) {
			hideOverlay();
		}

		// The panel is about to be hidden: hand focus back to its trigger
		// instead of dropping it to <body>.
		if (focusWasInPanel) {
			const trigger = getTrigger(item);
			if (trigger instanceof HTMLElement) {
				trigger.focus();
			} else {
				active.blur();
			}
		}
	}

	/**
	 * Move panel to document.body for reliable off-canvas fixed positioning.
	 *
	 * @param {HTMLElement} panel The panel element.
	 */
	function portalToBody(panel) {
		// Keep drawer panels inside the drawer DOM and its focus trap.
		if (isInDrawer(panel)) {
			return;
		}

		if (panel.parentElement && panel.parentElement !== document.body) {
			panel._snapOriginalParent = panel.parentElement;
			panel._snapOriginalNext = panel.nextSibling;
			document.body.appendChild(panel);
		}
	}

	/**
	 * Restore a previously portaled panel back to its original DOM position.
	 *
	 * @param {HTMLElement} panel The panel element.
	 * @return {boolean} Whether a portaled panel was moved back.
	 */
	function restoreFromBody(panel) {
		if (!panel._snapOriginalParent) {
			return false;
		}

		const parent = panel._snapOriginalParent;
		const next = panel._snapOriginalNext;

		if (next && next.parentElement === parent) {
			parent.insertBefore(panel, next);
		} else {
			parent.appendChild(panel);
		}

		panel._snapOriginalParent = null;
		panel._snapOriginalNext = null;

		return true;
	}

	/**
	 * Close all open mega panels.
	 *
	 * Leaving nothing behind matters more than closing quickly: a stale open class,
	 * a portaled panel or an `aria-expanded="true"` on a control whose panel moved
	 * away would all outlive the interaction that caused them.
	 */
	function closeAll() {
		currentHoveredMegaItem = null;

		document.querySelectorAll(DISCLOSURE_ITEMS).forEach((item) => {
			if (!(item instanceof HTMLElement)) {
				return;
			}

			const panel = getPanel(item);
			const link = getLink(item);

			if (panel) {
				resetListAnimations(panel);
			}

			if (panel && link) {
				closePanel(panel, link, item);
				return;
			}

			/*
			 * A mega item that lost its panel or its trigger cannot go through
			 * closePanel, but its open state still has to be cleared.
			 */
			item.classList.remove(ACCORDION_CLASS);

			if (panel) {
				panel.classList.remove(OPEN_CLASS);
				restoreFromBody(panel);
			}

			item.querySelectorAll(
				`:scope > .${TOGGLE_CLASS}, :scope > .nextora-submenu-toggle`
			).forEach((toggle) => toggle.setAttribute(ARIA_EXPANDED, 'false'));

			if (link) {
				link.setAttribute(ARIA_EXPANDED, 'false');
			}
		});

		/* A panel portaled out of its item can no longer be reached through it. */
		document
			.querySelectorAll(`.${PANEL_CLASS}.${OPEN_CLASS}`)
			.forEach((panel) => {
				if (!(panel instanceof HTMLElement)) {
					return;
				}

				panel.classList.remove(OPEN_CLASS);
				resetListAnimations(panel);
				restoreFromBody(panel);
			});

		hideOverlay();
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', init);
	} else {
		init();
	}

	// Public API for external scripts to re-init the menu engine
	// on a cloned subtree (e.g. Snap Header clone-to-body portal).
	window.beplusVmnReInit = enhanceItems;
})();
