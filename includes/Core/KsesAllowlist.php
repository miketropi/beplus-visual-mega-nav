<?php
/**
 * Extended KSES allow-list for rendered block content.
 *
 * The default `wp_kses_post()` list strips inline SVG icons, responsive
 * `<picture>` / `<source>` markup and a11y attributes such as
 * `aria-haspopup` from the inner blocks of the header and navigation
 * blocks. This helper builds on the core `post` list and adds only the
 * tags and attributes those blocks need. Event handler attributes,
 * `<script>` and unsafe URL protocols are still removed by `wp_kses()`.
 *
 * @package Beplus\VisualMegaNav\Core
 */

declare(strict_types=1);

namespace Beplus\VisualMegaNav\Core;

/**
 * Shared allow-list used when echoing inner block HTML.
 */
final class KsesAllowlist {

	/**
	 * ARIA and role attributes added to common interactive / container tags.
	 *
	 * Core already adds several of these globally on WP 6.3+, they are
	 * repeated here so behavior is the same on the plugin's WP 6.0 floor.
	 *
	 * @var array<string, bool>
	 */
	private const ARIA_ATTRIBUTES = [
		'aria-controls' => true,
		'aria-current'  => true,
		'aria-expanded' => true,
		'aria-haspopup' => true,
		'aria-hidden'   => true,
		'aria-label'    => true,
		'role'          => true,
	];

	/**
	 * Tags that receive the extra ARIA attributes.
	 *
	 * @var list<string>
	 */
	private const ARIA_TAGS = [ 'a', 'button', 'nav', 'div', 'span', 'ul', 'li', 'img', 'header', 'section', 'figure', 'picture' ];

	/**
	 * Presentation attributes shared by every SVG element.
	 *
	 * Keys are lowercase because `wp_kses()` lowercases attribute names
	 * before matching (so `viewBox` in markup matches `viewbox` here).
	 *
	 * @var array<string, bool>
	 */
	private const SVG_COMMON_ATTRIBUTES = [
		'class'             => true,
		'id'                => true,
		'style'             => true,
		'fill'              => true,
		'fill-rule'         => true,
		'fill-opacity'      => true,
		'clip-rule'         => true,
		'stroke'            => true,
		'stroke-width'      => true,
		'stroke-linecap'    => true,
		'stroke-linejoin'   => true,
		'stroke-miterlimit' => true,
		'stroke-dasharray'  => true,
		'stroke-dashoffset' => true,
		'stroke-opacity'    => true,
		'opacity'           => true,
		'transform'         => true,
		'aria-hidden'       => true,
		'aria-label'        => true,
		'role'              => true,
	];

	/**
	 * Return the allowed HTML map for `wp_kses()`.
	 *
	 * @return array<string, array<string, bool>>
	 */
	public static function allowed_html(): array {
		$allowed = wp_kses_allowed_html( 'post' );

		foreach ( self::ARIA_TAGS as $tag ) {
			$allowed[ $tag ] = array_merge( $allowed[ $tag ] ?? [], self::ARIA_ATTRIBUTES );
		}

		$allowed['img'] = array_merge(
			$allowed['img'] ?? [],
			[
				'srcset'        => true,
				'sizes'         => true,
				'decoding'      => true,
				'fetchpriority' => true,
				'class'         => true,
				'id'            => true,
				'style'         => true,
				'title'         => true,
				'data-*'        => true,
			]
		);

		$allowed['picture'] = array_merge(
			$allowed['picture'] ?? [],
			[
				'class'  => true,
				'id'     => true,
				'style'  => true,
				'data-*' => true,
			]
		);

		$allowed['source'] = [
			'srcset' => true,
			'sizes'  => true,
			'media'  => true,
			'type'   => true,
			'src'    => true,
			'width'  => true,
			'height' => true,
		];

		$allowed['svg'] = array_merge(
			self::SVG_COMMON_ATTRIBUTES,
			[
				'xmlns'               => true,
				'viewbox'             => true,
				'width'               => true,
				'height'              => true,
				'focusable'           => true,
				'preserveaspectratio' => true,
				'aria-labelledby'     => true,
				'data-*'              => true,
			]
		);

		$allowed['g'] = self::SVG_COMMON_ATTRIBUTES;

		$allowed['path'] = array_merge( self::SVG_COMMON_ATTRIBUTES, [ 'd' => true ] );

		$allowed['circle'] = array_merge(
			self::SVG_COMMON_ATTRIBUTES,
			[
				'cx' => true,
				'cy' => true,
				'r'  => true,
			]
		);

		$allowed['rect'] = array_merge(
			self::SVG_COMMON_ATTRIBUTES,
			[
				'x'      => true,
				'y'      => true,
				'width'  => true,
				'height' => true,
				'rx'     => true,
				'ry'     => true,
			]
		);

		$allowed['line'] = array_merge(
			self::SVG_COMMON_ATTRIBUTES,
			[
				'x1' => true,
				'y1' => true,
				'x2' => true,
				'y2' => true,
			]
		);

		$allowed['polyline'] = array_merge( self::SVG_COMMON_ATTRIBUTES, [ 'points' => true ] );
		$allowed['polygon']  = array_merge( self::SVG_COMMON_ATTRIBUTES, [ 'points' => true ] );

		// Only `href` (a URI attribute, so protocol-checked by kses), not `xlink:href`.
		$allowed['use'] = array_merge(
			self::SVG_COMMON_ATTRIBUTES,
			[
				'href'   => true,
				'x'      => true,
				'y'      => true,
				'width'  => true,
				'height' => true,
			]
		);

		/**
		 * Filter the allow-list used for header / navigation inner block HTML.
		 *
		 * @param array<string, array<string, bool>> $allowed Allowed tags and attributes.
		 */
		$filtered = apply_filters( 'beplus_vmn_allowed_html', $allowed );

		return is_array( $filtered ) ? $filtered : $allowed;
	}

	/**
	 * Sanitize rendered block HTML with the extended allow-list.
	 *
	 * @param string $html Rendered inner block HTML.
	 * @return string
	 */
	public static function sanitize( string $html ): string {
		return wp_kses( $html, self::allowed_html() );
	}
}
