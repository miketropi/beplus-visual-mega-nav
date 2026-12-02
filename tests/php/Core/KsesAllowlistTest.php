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
			$message = 'wp_kses() unavailable. Set WP_TESTS_DIR or WP_CORE_DIR.';

			// Fail only when this env is set (CI's WP-core job sets it).
			// Do not key off GITHUB_ACTIONS: php-tests has no WP core yet.
			if ( getenv( 'BEPLUS_VMN_REQUIRE_KSES' ) ) {
				$this->fail( $message );
			}

			$this->markTestSkipped( $message );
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

	public function test_javascript_srcset_candidates_are_removed(): void {
		$html = '<img src="a.jpg" srcset="javascript:alert(1) 1x" alt="">'
			. '<img src="b.jpg" srcset=" JaVaScRiPt:alert(2) 1x, java&#x09;script:alert(3) 2x" alt="">'
			. '<img src="c.jpg" srcset="&#106;avascript:alert(4) 1x" alt="">'
			. '<picture><source srcset="javascript:alert(5)" type="image/webp"><img src="d.jpg" alt=""></picture>';

		$out = KsesAllowlist::sanitize( $html );

		$this->assertStringNotContainsString( 'srcset', $out );
		$this->assertStringNotContainsStringIgnoringCase( 'script:', $out );
		$this->assertStringContainsString( '<img src="a.jpg"', $out );
		$this->assertMatchesRegularExpression( '#<source\s+type="image/webp">#', $out );
	}

	public function test_data_srcset_candidates_are_removed(): void {
		$html = '<picture><source srcset="data:image/svg+xml,%3Csvg%20onload%3Dalert(1)%3E 1x" type="image/svg+xml">'
			. '<source srcset="DaTa:image/png;base64,AAAA 1x, data&#58;text/html,x 2x">'
			. '<img src="e.jpg" srcset="data:image/svg+xml;base64,PHN2Zz4= 2x" alt=""></picture>';

		$out = KsesAllowlist::sanitize( $html );

		$this->assertStringNotContainsString( 'srcset', $out );
		$this->assertStringNotContainsStringIgnoringCase( 'data:', $out );
		$this->assertStringNotContainsStringIgnoringCase( 'data&#58;', $out );
		$this->assertStringContainsString( '<img src="e.jpg"', $out );
	}

	public function test_only_unsafe_srcset_candidates_are_removed(): void {
		$html = '<img src="f.jpg" srcset="https://cdn.example.com/f-800.jpg?w=800&amp;q=80 800w, javascript:alert(1) 900w, /wp-content/uploads/f-1200.jpg 1200w, data:image/png;base64,AAAA 1300w, f-1600.jpg 1600w" sizes="100vw" alt="">'
			. '<picture><source srcset="http://example.com/g.webp 1x, data:image/webp;base64,AAAA 2x" type="image/webp"><img src="g.jpg" alt=""></picture>';

		$out = KsesAllowlist::sanitize( $html );

		$this->assertStringContainsString( 'srcset="https://cdn.example.com/f-800.jpg?w=800&amp;q=80 800w, /wp-content/uploads/f-1200.jpg 1200w, f-1600.jpg 1600w"', $out );
		$this->assertStringContainsString( '<source srcset="http://example.com/g.webp 1x" type="image/webp">', $out );
		$this->assertStringNotContainsStringIgnoringCase( 'javascript:', $out );
		$this->assertStringNotContainsStringIgnoringCase( 'data:', $out );
	}

	public function test_safe_srcset_is_unchanged(): void {
		$html = '<picture><source srcset="https://example.com/h.avif 1x, //example.com/h@2x.avif 2x" type="image/avif">'
			. '<img src="h.jpg" srcset="../uploads/h.jpg 1x, h@2x.jpg 2x" alt=""></picture>';

		$out = KsesAllowlist::sanitize( $html );

		$this->assertStringContainsString( '<source srcset="https://example.com/h.avif 1x, //example.com/h@2x.avif 2x" type="image/avif">', $out );
		$this->assertStringContainsString( 'srcset="../uploads/h.jpg 1x, h@2x.jpg 2x"', $out );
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
