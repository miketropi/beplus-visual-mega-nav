<?php
/**
 * Tests for the extended KSES allow-list.
 *
 * @package Beplus\VisualMegaNav\Tests
 */

declare(strict_types=1);

namespace Beplus\VisualMegaNav\Tests\Core;

use Beplus\VisualMegaNav\Core\KsesAllowlist;
use PHPUnit\Framework\TestCase;

/**
 * @covers \Beplus\VisualMegaNav\Core\KsesAllowlist
 */
final class KsesAllowlistTest extends TestCase {

	protected function setUp(): void {
		parent::setUp();

		if ( ! function_exists( 'wp_kses' ) ) {
			$this->markTestSkipped( 'wp_kses() unavailable. Set WP_TESTS_DIR or WP_CORE_DIR.' );
		}
	}

	public function test_inline_svg_and_children_survive(): void {
		$html = '<button class="icon"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'
			. '<g><path d="M3 6h18"/><circle cx="12" cy="12" r="3"/><rect x="1" y="1" width="4" height="4" rx="1"/>'
			. '<line x1="0" y1="0" x2="1" y2="1"/><polyline points="0,0 1,1"/><polygon points="0,0 1,1 1,0"/><use href="#icon-cart"/></g></svg></button>';

		$out = KsesAllowlist::sanitize( $html );

		$this->assertStringContainsString( '<svg', $out );
		// kses lowercases attribute names; the HTML parser maps `viewbox` back to `viewBox` inside SVG.
		$this->assertStringContainsStringIgnoringCase( 'viewBox="0 0 24 24"', $out );
		$this->assertStringContainsString( 'xmlns="http://www.w3.org/2000/svg"', $out );
		$this->assertStringContainsString( 'stroke-linecap="round"', $out );
		$this->assertStringContainsString( 'aria-hidden="true"', $out );
		$this->assertStringContainsString( 'focusable="false"', $out );
		$this->assertStringContainsString( '<path d="M3 6h18"', $out );
		$this->assertStringContainsString( '<g>', $out );
		$this->assertStringContainsString( '<circle cx="12" cy="12" r="3"', $out );
		$this->assertStringContainsString( '<rect x="1" y="1" width="4" height="4" rx="1"', $out );
		$this->assertStringContainsString( '<line x1="0"', $out );
		$this->assertStringContainsString( '<polyline points="0,0 1,1"', $out );
		$this->assertStringContainsString( '<polygon points="0,0 1,1 1,0"', $out );
		$this->assertStringContainsString( '<use href="#icon-cart"', $out );
	}

	public function test_picture_and_source_survive(): void {
		$html = '<picture class="promo"><source srcset="promo.avif 1x, promo@2x.avif 2x" type="image/avif" media="(min-width: 768px)" sizes="100vw">'
			. '<source srcset="promo.webp" type="image/webp"><img src="promo.jpg" srcset="promo.jpg 1x, promo@2x.jpg 2x" sizes="(min-width: 768px) 50vw, 100vw" alt="Promo" loading="lazy" decoding="async" width="600" height="400"></picture>';

		$out = KsesAllowlist::sanitize( $html );

		$this->assertStringContainsString( '<picture class="promo">', $out );
		$this->assertStringContainsString( '<source srcset="promo.avif 1x, promo@2x.avif 2x" type="image/avif" media="(min-width: 768px)" sizes="100vw"', $out );
		$this->assertStringContainsString( '<source srcset="promo.webp" type="image/webp"', $out );
		$this->assertStringContainsString( 'srcset="promo.jpg 1x, promo@2x.jpg 2x"', $out );
		$this->assertStringContainsString( 'sizes="(min-width: 768px) 50vw, 100vw"', $out );
		$this->assertStringContainsString( 'decoding="async"', $out );
		$this->assertStringContainsString( '</picture>', $out );
	}

	public function test_aria_attributes_survive(): void {
		$html = '<nav aria-label="Main"><ul role="menubar"><li role="none"><a href="/shop" aria-haspopup="true" aria-expanded="false" aria-controls="panel-1" aria-current="page">Shop</a>'
			. '<button aria-haspopup="menu" aria-expanded="true" aria-controls="panel-1">Toggle</button></li></ul></nav>'
			. '<div id="panel-1" role="region" aria-hidden="true" data-panel-id="1"></div>';

		$out = KsesAllowlist::sanitize( $html );

		$this->assertStringContainsString( '<a href="/shop" aria-haspopup="true" aria-expanded="false" aria-controls="panel-1" aria-current="page">', $out );
		$this->assertStringContainsString( '<button aria-haspopup="menu" aria-expanded="true" aria-controls="panel-1">', $out );
		$this->assertStringContainsString( '<nav aria-label="Main">', $out );
		$this->assertStringContainsString( '<ul role="menubar">', $out );
		$this->assertStringContainsString( 'data-panel-id="1"', $out );
		$this->assertStringContainsString( 'aria-hidden="true"', $out );
	}

	public function test_script_tags_are_stripped(): void {
		$out = KsesAllowlist::sanitize( '<div>ok</div><script>alert(1)</script><svg><script>alert(2)</script></svg>' );

		$this->assertStringNotContainsString( '<script', $out );
		$this->assertStringContainsString( '<div>ok</div>', $out );
	}

	public function test_event_handler_attributes_are_stripped(): void {
		$html = '<a href="/x" onclick="alert(1)">x</a><img src="a.jpg" onerror="alert(2)">'
			. '<svg onload="alert(3)" viewBox="0 0 1 1"><path d="M0 0" onmouseover="alert(4)"/></svg>'
			. '<button onfocus="alert(5)" aria-haspopup="true">b</button>';

		$out = KsesAllowlist::sanitize( $html );

		$this->assertDoesNotMatchRegularExpression( '/\son[a-z]+\s*=/i', $out );
		$this->assertStringContainsStringIgnoringCase( '<svg viewBox="0 0 1 1">', $out );
		$this->assertStringContainsString( 'aria-haspopup="true"', $out );
	}

	public function test_javascript_urls_are_neutralized(): void {
		$html = '<a href="javascript:alert(1)">a</a><a href=" JaVaScRiPt:alert(2)">b</a>'
			. '<svg><use href="javascript:alert(3)"/></svg><img src="javascript:alert(4)">';

		$out = KsesAllowlist::sanitize( $html );

		$this->assertStringNotContainsStringIgnoringCase( 'javascript:', $out );
	}

	public function test_xlink_href_is_not_allowed(): void {
		$out = KsesAllowlist::sanitize( '<svg><use xlink:href="javascript:alert(1)"/></svg>' );

		$this->assertStringNotContainsString( 'xlink:href', $out );
	}

	public function test_allowed_html_is_filterable(): void {
		if ( ! function_exists( 'add_filter' ) ) {
			$this->markTestSkipped( 'add_filter() unavailable.' );
		}

		$callback = static function ( array $allowed ): array {
			unset( $allowed['svg'] );
			return $allowed;
		};

		add_filter( 'beplus_vmn_allowed_html', $callback );
		$allowed = KsesAllowlist::allowed_html();
		remove_filter( 'beplus_vmn_allowed_html', $callback );

		$this->assertArrayNotHasKey( 'svg', $allowed );
		$this->assertArrayHasKey( 'picture', KsesAllowlist::allowed_html() );
	}
}
