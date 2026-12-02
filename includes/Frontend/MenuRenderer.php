<?php
/**
 * Frontend mega menu renderer.
 *
 * Replaces default sub-menus with mega menu panels for items
 * that have mega menu enabled.
 *
 * @package Beplus\VisualMegaNav\Frontend
 */

declare(strict_types=1);

namespace Beplus\VisualMegaNav\Frontend;

use Beplus\VisualMegaNav\Core\MetaKeys;
use Walker;

/**
 * Register frontend hooks for rendering mega menus.
 */
final class MenuRenderer {

	/**
	 * Cache: menu term ID => has mega items.
	 *
	 * @var array<int, bool>
	 */
	private array $menu_mega_cache = [];

	/**
	 * Register hooks.
	 *
	 * @return void
	 */
	public function register(): void {
		add_filter( 'wp_nav_menu_args', [ $this, 'override_walker' ], 99 );
		add_filter( 'nextora_header_block_nav_menu_args', [ $this, 'override_walker' ], 99, 1 );
		add_action( 'wp_enqueue_scripts', [ $this, 'enqueue_frontend_assets' ] );
		add_filter( 'nav_menu_css_class', [ $this, 'add_mega_menu_class' ], 10, 4 );
		add_filter( 'nav_menu_css_class', [ $this, 'add_indicator_mode_class' ], 11, 4 );
	}

	/**
	 * Wrap the menu walker so mega panels are injected without breaking theme markup.
	 *
	 * @param array<string, mixed> $args Menu arguments.
	 * @return array<string, mixed>
	 */
	public function override_walker( array $args ): array {
		return $this->maybe_wrap_walker( $args );
	}

	/**
	 * Wrap walker when this menu should render mega panels.
	 *
	 * @param array<string, mixed> $args Menu arguments.
	 * @return array<string, mixed>
	 */
	private function maybe_wrap_walker( array $args ): array {
		if ( isset( $args['walker'] ) && $args['walker'] instanceof MegaMenuWalkerDelegator ) {
			return $args;
		}

		if ( ! $this->should_apply_walker( $args ) ) {
			return $args;
		}

		$inner = $args['walker'] ?? null;

		if ( is_string( $inner ) && class_exists( $inner ) && is_subclass_of( $inner, \Walker::class ) ) {
			$inner = new $inner();
		}

		if ( ! $inner instanceof Walker ) {
			$inner = null;
		}

		$args['walker'] = new MegaMenuWalkerDelegator( $inner );

		return $args;
	}

	/**
	 * Decide whether mega menu walker wrapping should run for these menu args.
	 *
	 * @param array<string, mixed> $args Menu arguments.
	 * @return bool
	 */
	private function should_apply_walker( array $args ): bool {
		$filtered = apply_filters( 'beplus_vmn_apply_walker', null, $args );
		if ( null !== $filtered ) {
			return (bool) $filtered;
		}

		$locations = apply_filters( 'beplus_vmn_locations', [ 'primary', 'main-menu', 'header' ] );

		if (
			! empty( $args['theme_location'] )
			&& in_array( $args['theme_location'], $locations, true )
		) {
			return true;
		}

		$menu_id = $args['menu'] instanceof \WP_Term ? $args['menu']->term_id : (int) $args['menu'];

		if ( ! empty( $args['menu'] ) && $this->menu_has_mega_items( $menu_id ) ) {
			return true;
		}

		return false;
	}

	/**
	 * Check whether a menu contains any mega menu items.
	 *
	 * @param int $menu_id Nav menu term ID.
	 * @return bool
	 */
	private function menu_has_mega_items( int $menu_id ): bool {
		if ( $menu_id <= 0 ) {
			return false;
		}

		if ( isset( $this->menu_mega_cache[ $menu_id ] ) ) {
			return $this->menu_mega_cache[ $menu_id ];
		}

		$items = wp_get_nav_menu_items( $menu_id );
		if ( ! is_array( $items ) ) {
			$this->menu_mega_cache[ $menu_id ] = false;
			return false;
		}

		foreach ( $items as $item ) {
			if ( ! $item instanceof \WP_Post ) {
				continue;
			}

			/*
			 * Only a top-level item can carry a panel, so only a top-level item can
			 * make this menu need walker wrapping. `menu_item_parent` is the menu's
			 * own record of the depth a walker would report.
			 */
			if ( 0 !== $this->menu_item_parent_id( $item ) ) {
				continue;
			}

			if ( MegaMenuPanelRenderer::is_mega_item( $item ) ) {
				$this->menu_mega_cache[ $menu_id ] = true;
				return true;
			}
		}

		$this->menu_mega_cache[ $menu_id ] = false;
		return false;
	}

	/**
	 * Parent menu item id of a menu item.
	 *
	 * `wp_get_nav_menu_items()` returns `WP_Post` rows that
	 * `wp_setup_nav_menu_item()` decorates at runtime, so the navigation fields are
	 * not declared on the class and are read as dynamic properties.
	 *
	 * @param \WP_Post $item Menu item.
	 * @return int Parent item id; 0 for a top-level item.
	 */
	private function menu_item_parent_id( \WP_Post $item ): int {
		$fields = get_object_vars( $item );

		return isset( $fields['menu_item_parent'] ) ? (int) $fields['menu_item_parent'] : 0;
	}

	/**
	 * Add CSS class to li elements that have mega menu enabled.
	 *
	 * @param string[]  $classes CSS classes.
	 * @param \WP_Post  $item    Menu item.
	 * @param \stdClass $args    Menu args.
	 * @param int       $depth   Depth.
	 * @return string[]
	 */
	public function add_mega_menu_class( array $classes, \WP_Post $item, \stdClass $args, int $depth ): array {
		/*
		 * These classes describe a panel that will actually be rendered. An item that
		 * is enabled but has no panel content keeps its ordinary submenu, so it must
		 * not receive mega classes that would make the theme style, relocate or
		 * suppress it.
		 */
		if ( ! MegaMenuPanelRenderer::is_mega_item( $item, $depth ) ) {
			return $classes;
		}

		$classes[] = 'has-mega-menu';
		// Allows theme mobile nav toggles / accordion styling (e.g. Nextora).
		$classes[] = 'menu-item-has-children';

		$settings  = json_decode( (string) ( MetaKeys::get( $item->ID, MetaKeys::SETTINGS ) ?: '{}' ), true );
		$width     = is_array( $settings ) ? ( $settings['width'] ?? 'container' ) : 'container';
		$classes[] = 'has-mega-menu--' . sanitize_html_class( (string) $width );

		return $classes;
	}

	/**
	 * Add the caret-ownership class to top-level items that open a panel.
	 *
	 * A top-level item with a mega panel or sub-menu can show one caret from two
	 * sources: the link's own `::after` (drawn by the plugin or by the theme) or
	 * the icon of the disclosure toggle button. The class tells the stylesheet
	 * which one to show, per item, so exactly one is visible:
	 *
	 * - `beplus-vmn-indicator--link` (default, same look as 0.0.26): the link's
	 *   caret stays; only the toggle's icon is hidden. The toggle button keeps
	 *   working (keyboard, aria-expanded).
	 * - `beplus-vmn-indicator--toggle`: the toggle icon is the caret and the
	 *   link's `::after` is suppressed.
	 *
	 * @param string[]  $classes CSS classes.
	 * @param \WP_Post  $item    Menu item.
	 * @param \stdClass $args    Menu args.
	 * @param int       $depth   Depth.
	 * @return string[]
	 */
	public function add_indicator_mode_class( array $classes, \WP_Post $item, \stdClass $args, int $depth ): array {
		if ( 0 !== $depth ) {
			return $classes;
		}

		if ( ! in_array( 'has-mega-menu', $classes, true ) && ! in_array( 'menu-item-has-children', $classes, true ) ) {
			return $classes;
		}

		/**
		 * Filter which element draws the caret of a top-level item.
		 *
		 * @since 0.0.28
		 *
		 * @param string    $mode  'link' (default, the link's caret, like 0.0.26) or 'toggle' (the toggle button icon).
		 * @param \WP_Post  $item  Menu item.
		 * @param \stdClass $args  Menu args.
		 * @param int       $depth Depth (always 0).
		 */
		$mode = apply_filters( 'beplus_vmn_indicator_mode', 'link', $item, $args, $depth );
		$mode = 'toggle' === $mode ? 'toggle' : 'link';

		$classes[] = 'beplus-vmn-indicator--' . $mode;

		return $classes;
	}

	/**
	 * Enqueue minimal frontend CSS/JS.
	 *
	 * @return void
	 */
	public function enqueue_frontend_assets(): void {
		// Inline style handle for snap-header block per-instance CSS.
		wp_register_style( 'beplus-vmn-header-inline', false, [], BEPLUS_VISUAL_MEGA_NAV_VERSION );
		wp_enqueue_style( 'beplus-vmn-header-inline' );
		wp_style_add_data( 'beplus-vmn-header-inline', 'group', 1 );

		wp_enqueue_style(
			'beplus-vmn-front',
			BEPLUS_VISUAL_MEGA_NAV_URL . 'assets/css/frontend.css',
			[],
			BEPLUS_VISUAL_MEGA_NAV_VERSION
		);

		wp_enqueue_style(
			'beplus-vmn-header',
			BEPLUS_VISUAL_MEGA_NAV_URL . 'blocks/beplus-header/style.css',
			[],
			BEPLUS_VISUAL_MEGA_NAV_VERSION
		);

		wp_enqueue_style(
			'beplus-vmn-navigation',
			BEPLUS_VISUAL_MEGA_NAV_URL . 'blocks/beplus-navigation/style.css',
			[],
			BEPLUS_VISUAL_MEGA_NAV_VERSION
		);

		wp_enqueue_style(
			'beplus-vmn-nav-toggle',
			BEPLUS_VISUAL_MEGA_NAV_URL . 'blocks/nav-toggle/style.css',
			[],
			BEPLUS_VISUAL_MEGA_NAV_VERSION
		);

		wp_enqueue_style(
			'beplus-vmn-nav-menu-area',
			BEPLUS_VISUAL_MEGA_NAV_URL . 'blocks/nav-menu-area/style.css',
			[],
			BEPLUS_VISUAL_MEGA_NAV_VERSION
		);

		wp_enqueue_style(
			'beplus-vmn-tab-container',
			BEPLUS_VISUAL_MEGA_NAV_URL . 'blocks/tab-container/style.css',
			[],
			BEPLUS_VISUAL_MEGA_NAV_VERSION
		);

		wp_enqueue_script(
			'beplus-vmn-front',
			BEPLUS_VISUAL_MEGA_NAV_URL . 'assets/js/frontend.js',
			[],
			(string) filemtime( BEPLUS_VISUAL_MEGA_NAV_DIR . 'assets/js/frontend.js' ),
			true
		);

		$tabs_ver = (string) filemtime( BEPLUS_VISUAL_MEGA_NAV_DIR . 'assets/js/tabs.js' );

		wp_enqueue_script(
			'beplus-vmn-tabs',
			BEPLUS_VISUAL_MEGA_NAV_URL . 'assets/js/tabs.js',
			[],
			$tabs_ver,
			true
		);
	}
}
