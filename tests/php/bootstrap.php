<?php
/**
 * PHPUnit bootstrap.
 *
 * Loads WordPress test suite. Adjust the path to your local
 * wordpress-tests-lib installation.
 *
 * @package Beplus\VisualMegaNav\Tests
 */

declare(strict_types=1);

// Load Composer autoloader.
require_once dirname( __DIR__, 2 ) . '/vendor/autoload.php';

// Point to your WP test suite bootstrap.
// See: https://make.wordpress.org/core/handbook/testing/automated-testing/phpunit/
$beplus_vmn_tests_dir = getenv( 'WP_TESTS_DIR' ) ?: '/tmp/wordpress-tests-lib';

if ( file_exists( $beplus_vmn_tests_dir . '/includes/functions.php' ) ) {
	require_once $beplus_vmn_tests_dir . '/includes/functions.php';

	tests_add_filter( 'muplugins_loaded', static function (): void {
		require dirname( __DIR__, 2 ) . '/beplus-visual-mega-nav.php';
	} );

	require $beplus_vmn_tests_dir . '/includes/bootstrap.php';

	return;
} else {
	/*
	 * Lightweight fallback for unit tests that only need KSES.
	 *
	 * Point WP_CORE_DIR at any WordPress checkout (a directory that
	 * contains wp-includes/). Only the hook, formatting, functions,
	 * HTML API and KSES files are loaded, no database is required.
	 * Tests that need these functions skip themselves when absent.
	 */
	$beplus_vmn_core_dir = rtrim( (string) ( getenv( 'WP_CORE_DIR' ) ?: '/tmp/wordpress' ), '/' ) . '/';

	if ( file_exists( $beplus_vmn_core_dir . 'wp-includes/kses.php' ) ) {
		define( 'ABSPATH', $beplus_vmn_core_dir );
		define( 'WPINC', 'wp-includes' );

		$beplus_vmn_core_files = [
			'compat-utf8.php',
			'compat.php',
			'utf8.php',
			'plugin.php',
			'formatting.php',
			'functions.php',
			'class-wp-token-map.php',
			'html-api/html5-named-character-references.php',
			'html-api/class-wp-html-attribute-token.php',
			'html-api/class-wp-html-span.php',
			'html-api/class-wp-html-doctype-info.php',
			'html-api/class-wp-html-text-replacement.php',
			'html-api/class-wp-html-decoder.php',
			'html-api/class-wp-html-tag-processor.php',
			'kses.php',
		];

		foreach ( $beplus_vmn_core_files as $beplus_vmn_core_file ) {
			if ( file_exists( ABSPATH . WPINC . '/' . $beplus_vmn_core_file ) ) {
				require_once ABSPATH . WPINC . '/' . $beplus_vmn_core_file;
			}
		}
	}
}

/*
 * Without the WordPress test library the units still run: they need only the few
 * core functions and the two walker base classes in `wp-stubs.php`, and every
 * stub is declared only when core has not already provided the symbol. A run with
 * a real test library therefore uses the real implementation and this file
 * declares nothing.
 */
require_once __DIR__ . '/wp-stubs.php';
