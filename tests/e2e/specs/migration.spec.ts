/**
 * Migration tests for the Show / Hide Section block.
 *
 * Posts saved by 2.x hold the summary text directly in the section's
 * <summary> and the body directly in the <details>. Opening such a post must
 * migrate each section to the summary + details inner blocks without a
 * validation failure and without losing the section's own attributes.
 *
 * WordPress 7.1 keeps a block's anchor in its comment. Older versions wrote
 * it only to the element's `id`, and core recovers it from there for a block
 * type or deprecation entry that declares `supports.anchor`. Both shapes must
 * stay valid.
 *
 * @package show-hide-section-block
 */
import { test, expect } from '@wordpress/e2e-test-utils-playwright';

/**
 * Markup as saved by 2.0.3: one section with wide alignment and its anchor in
 * the block comment, one with an empty summary, and one with its anchor only
 * in the HTML.
 */
const LEGACY_CONTENT = `<!-- wp:happyprime/show-hide-group -->
<div class="wp-block-happyprime-show-hide-group"><!-- wp:happyprime/show-hide-section {"anchor":"legacy-anchor","align":"wide"} -->
<details id="legacy-anchor" class="wp-block-happyprime-show-hide-section alignwide"><summary>Legacy <strong>summary</strong> &amp; more</summary><!-- wp:paragraph -->
<p>Legacy body.</p>
<!-- /wp:paragraph --></details>
<!-- /wp:happyprime/show-hide-section -->

<!-- wp:happyprime/show-hide-section -->
<details class="wp-block-happyprime-show-hide-section"><summary></summary><!-- wp:paragraph -->
<p>Body under an empty summary.</p>
<!-- /wp:paragraph --></details>
<!-- /wp:happyprime/show-hide-section -->

<!-- wp:happyprime/show-hide-section {"align":"wide"} -->
<details id="html-anchor" class="wp-block-happyprime-show-hide-section alignwide"><summary>Anchor in the HTML</summary><!-- wp:paragraph -->
<p>Body under an HTML-only anchor.</p>
<!-- /wp:paragraph --></details>
<!-- /wp:happyprime/show-hide-section --></div>
<!-- /wp:happyprime/show-hide-group -->`;

/**
 * Current markup as an older WordPress saved it: the section's anchor is only
 * in the HTML.
 */
const HTML_ANCHOR_CONTENT = `<!-- wp:happyprime/show-hide-group -->
<div class="wp-block-happyprime-show-hide-group"><!-- wp:happyprime/show-hide-section -->
<details id="html-anchor" class="wp-block-happyprime-show-hide-section"><!-- wp:happyprime/show-hide-summary -->
<summary class="wp-block-happyprime-show-hide-summary">Anchor in the HTML</summary>
<!-- /wp:happyprime/show-hide-summary -->

<!-- wp:happyprime/show-hide-details -->
<!-- wp:paragraph -->
<p>Body under an HTML-only anchor.</p>
<!-- /wp:paragraph -->
<!-- /wp:happyprime/show-hide-details --></details>
<!-- /wp:happyprime/show-hide-section --></div>
<!-- /wp:happyprime/show-hide-group -->`;

test.describe( 'Show / Hide Section block — 2.x migration', () => {
	test( 'sections saved by 2.x migrate without losing attributes', async ( {
		admin,
		editor,
		requestUtils,
	} ) => {
		const post = await requestUtils.createPost( {
			title: 'Legacy show/hide markup',
			content: LEGACY_CONTENT,
			status: 'draft',
		} );

		await admin.editPost( post.id );

		const [ group ] = await editor.getBlocks( { full: true } );
		expect( group.name ).toBe( 'happyprime/show-hide-group' );
		expect( group.isValid ).toBe( true );
		expect( group.innerBlocks ).toHaveLength( 3 );

		const [ anchored, emptySummary, htmlAnchored ] = group.innerBlocks;

		for ( const section of [ anchored, emptySummary, htmlAnchored ] ) {
			expect( section.name ).toBe( 'happyprime/show-hide-section' );
			expect( section.isValid ).toBe( true );
			expect(
				section.innerBlocks.map( ( block ) => block.name )
			).toEqual( [
				'happyprime/show-hide-summary',
				'happyprime/show-hide-details',
			] );
		}

		// The section keeps its own attributes; only the summary moves.
		expect( anchored.attributes.anchor ).toBe( 'legacy-anchor' );
		expect( anchored.attributes.align ).toBe( 'wide' );
		expect( anchored.attributes.summary ).toBeUndefined();

		const [ summary, details ] = anchored.innerBlocks;
		expect( summary.attributes.summary ).toBe(
			'Legacy <strong>summary</strong> &amp; more'
		);
		expect( details.innerBlocks[ 0 ].attributes.content ).toBe(
			'Legacy body.'
		);

		expect( emptySummary.innerBlocks[ 0 ].attributes.summary ).toBe( '' );
		expect(
			emptySummary.innerBlocks[ 1 ].innerBlocks[ 0 ].attributes.content
		).toBe( 'Body under an empty summary.' );

		// An anchor that was only in the HTML is recovered and kept.
		expect( htmlAnchored.attributes.anchor ).toBe( 'html-anchor' );
		expect( htmlAnchored.attributes.align ).toBe( 'wide' );
		expect( htmlAnchored.innerBlocks[ 0 ].attributes.summary ).toBe(
			'Anchor in the HTML'
		);
		expect( await editor.getEditedPostContent() ).toContain(
			'id="html-anchor"'
		);
	} );

	test( 'a current section keeps an anchor that is only in its HTML', async ( {
		admin,
		editor,
		requestUtils,
	} ) => {
		const post = await requestUtils.createPost( {
			title: 'Anchor only in the HTML',
			content: HTML_ANCHOR_CONTENT,
			status: 'draft',
		} );

		await admin.editPost( post.id );

		const [ group ] = await editor.getBlocks( { full: true } );
		const [ section ] = group.innerBlocks;

		expect( group.isValid ).toBe( true );
		expect( section.name ).toBe( 'happyprime/show-hide-section' );
		expect( section.isValid ).toBe( true );
		expect( section.attributes.anchor ).toBe( 'html-anchor' );
		expect( await editor.getEditedPostContent() ).toContain(
			'id="html-anchor"'
		);
	} );

	test( 'a group saved under a translated label migrates', async ( {
		admin,
		page,
	} ) => {
		await admin.createNewPost();

		// Markup as 3.1.0 saved it for an editor whose locale translated
		// "Open all". Parsing it with that translation loaded must match the
		// deprecated save, alignment and colour classes included.
		const result = await page.evaluate( () => {
			const { i18n, blocks } = window.wp;
			const content = `<!-- wp:happyprime/show-hide-group {"hasToggle":true,"align":"wide","backgroundColor":"accent-5"} -->
<div class="wp-block-happyprime-show-hide-group alignwide has-accent-5-background-color has-background"><button class="toggle-all" aria-expanded="false">Alle öffnen</button></div>
<!-- /wp:happyprime/show-hide-group -->`;

			i18n.setLocaleData(
				{ 'Open all': [ 'Alle öffnen' ] },
				'show-hide-section-block'
			);
			const [ group ] = blocks.parse( content );
			i18n.resetLocaleData( {}, 'show-hide-section-block' );

			return {
				isValid: group.isValid,
				attributes: group.attributes,
				saved: blocks.serialize( group ),
			};
		} );

		expect( result.isValid ).toBe( true );
		expect( result.attributes ).toMatchObject( {
			hasToggle: true,
			align: 'wide',
			backgroundColor: 'accent-5',
		} );
		expect( result.saved ).toContain(
			'<button class="toggle-all" aria-expanded="false">Open all</button>'
		);
	} );
} );
