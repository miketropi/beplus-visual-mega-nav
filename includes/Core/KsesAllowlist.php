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
	 * Tags whose `srcset` candidates are protocol-checked after `wp_kses()`.
	 *
	 * @var list<string>
	 */
	private const SRCSET_TAGS = [ 'img', 'source' ];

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
		$allowed = self::allowed_html();

		if ( ! class_exists( 'WP_HTML_Tag_Processor' ) ) {
			// WordPress < 6.2: srcset cannot be checked below, so drop it.
			foreach ( self::SRCSET_TAGS as $tag ) {
				if ( isset( $allowed[ $tag ] ) && is_array( $allowed[ $tag ] ) ) {
					unset( $allowed[ $tag ]['srcset'] );
				}
			}

			return wp_kses( $html, $allowed );
		}

		return self::filter_srcset( wp_kses( $html, $allowed ) );
	}

	/**
	 * Protocol-check every `srcset` candidate on `img` and `source`.
	 *
	 * `srcset` is not one of `wp_kses_uri_attributes()`, so `wp_kses()`
	 * leaves its URLs untouched. A candidate is kept only when
	 * `wp_kses_bad_protocol()` returns its URL unchanged, which rejects
	 * `javascript:`, `data:` and other protocols outside
	 * `wp_allowed_protocols()` (also when obfuscated with entities,
	 * whitespace or case) and keeps http(s) and relative URLs. The
	 * attribute is removed when no candidate is left.
	 *
	 * @param string $html HTML already filtered by `wp_kses()`.
	 * @return string
	 */
	private static function filter_srcset( string $html ): string {
		if ( false === stripos( $html, 'srcset' ) ) {
			return $html;
		}

		$processor = new \WP_HTML_Tag_Processor( $html );

		while ( $processor->next_tag() ) {
			if ( ! in_array( strtolower( (string) $processor->get_tag() ), self::SRCSET_TAGS, true ) ) {
				continue;
			}

			$srcset = $processor->get_attribute( 'srcset' );
			if ( null === $srcset ) {
				continue;
			}

			$safe = is_string( $srcset ) ? self::safe_srcset( $srcset ) : '';

			if ( '' === $safe ) {
				$processor->remove_attribute( 'srcset' );
			} elseif ( $safe !== $srcset ) {
				$processor->set_attribute( 'srcset', $safe );
			}
		}

		return $processor->get_updated_html();
	}

	/**
	 * Return the `srcset` value with unsafe candidates removed.
	 *
	 * Candidates are split the way browsers do (HTML "parse a srcset
	 * attribute"): the URL runs to the next whitespace, a trailing comma
	 * ends the candidate, otherwise descriptors run to the next comma
	 * outside parentheses. The value is returned unchanged when every
	 * candidate is safe.
	 *
	 * @param string $srcset Decoded attribute value.
	 * @return string Safe value, or '' when no candidate is left.
	 */
	private static function safe_srcset( string $srcset ): string {
		$whitespace = " \t\n\r\f";
		$length     = strlen( $srcset );
		$position   = 0;
		$kept       = [];
		$dropped    = false;

		while ( $position < $length ) {
			$position += strspn( $srcset, $whitespace . ',', $position );
			if ( $position >= $length ) {
				break;
			}

			$url_length  = strcspn( $srcset, $whitespace, $position );
			$url         = substr( $srcset, $position, $url_length );
			$position   += $url_length;
			$descriptors = '';

			if ( str_ends_with( $url, ',' ) ) {
				$url = rtrim( $url, ',' );
			} else {
				$start     = $position;
				$in_parens = false;

				while ( $position < $length ) {
					$char = $srcset[ $position ];
					if ( '(' === $char ) {
						$in_parens = true;
					} elseif ( ')' === $char ) {
						$in_parens = false;
					} elseif ( ',' === $char && ! $in_parens ) {
						break;
					}
					++$position;
				}

				$descriptors = trim( substr( $srcset, $start, $position - $start ), $whitespace );
			}

			if ( '' !== $url && self::valid_descriptors( $descriptors ) && wp_kses_bad_protocol( $url, wp_allowed_protocols() ) === $url ) {
				$kept[] = '' === $descriptors ? $url : $url . ' ' . $descriptors;
			} else {
				$dropped = true;
			}
		}

		return $dropped ? implode( ', ', $kept ) : trim( $srcset, $whitespace );
	}

	/**
	 * Whether srcset descriptors are empty or only width / height /
	 * density tokens (`800w`, `600h`, `1.5x`). Browsers ignore a candidate
	 * with any other descriptor, so it is dropped here too (for example
	 * `java<TAB>script:alert(1)` parses as URL `java` plus a junk token).
	 *
	 * @param string $descriptors Space separated descriptors.
	 * @return bool
	 */
	private static function valid_descriptors( string $descriptors ): bool {
		if ( '' === $descriptors ) {
			return true;
		}

		foreach ( preg_split( '/[ \t\n\r\f]+/', $descriptors ) ?: [] as $token ) {
			if ( ! preg_match( '/^(?:\d+[wh]|(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?x)$/i', $token ) ) {
				return false;
			}
		}

		return true;
	}
}
