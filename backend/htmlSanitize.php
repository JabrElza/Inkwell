<?php
declare(strict_types=1);

/**
 * Sanitizes serialized HTML produced by the story editor.
 *
 * Policy:
 * - Allowed formatting tags are preserved.
 * - All attributes are removed.
 * - Unsupported tags are removed, but their contents are preserved.
 * - Dangerous tags and everything inside them are removed completely.
 */
function sanitizeStoryHtml(string $html): string
{
    $allowedTags = [
        'p',
        'br',
        'h1',
        'h2',
        'strong',
        'em',
        'u',
        'blockquote',
        'ul',
        'ol',
        'li',
        'hr',
    ];

    $blockedTags = [
        'script',
        'style',
        'iframe',
        'object',
        'embed',
        'svg',
        'math',
        'link',
        'meta',
    ];

    $document = new DOMDocument('1.0', 'UTF-8');

    // User-generated HTML may be malformed. We do not want libxml
    // warnings dumped into the HTTP response.
    $previousErrorSetting = libxml_use_internal_errors(true);

    $document->loadHTML(
        '<?xml encoding="UTF-8"><body>' . $html . '</body>',
        LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD
    );

    libxml_clear_errors();
    libxml_use_internal_errors($previousErrorSetting);

    $body = $document->getElementsByTagName('body')->item(0);

    if ($body === null) {
        return '';
    }

    sanitizeHtmlNode($body, $allowedTags, $blockedTags);

    // Serialize only the contents of <body>.
    $cleanHtml = '';

    foreach ($body->childNodes as $child) {
        $cleanHtml .= $document->saveHTML($child);
    }

    return $cleanHtml;
}

/**
 * Recursively sanitizes a DOM node.
 */
function sanitizeHtmlNode(
    DOMNode $node,
    array $allowedTags,
    array $blockedTags
): void {
    // Copy the children because this function modifies the DOM
    // while traversing it.
    $children = [];

    foreach ($node->childNodes as $child) {
        $children[] = $child;
    }

    foreach ($children as $child) {
        if (!($child instanceof DOMElement)) {
            continue;
        }

        $tag = strtolower($child->tagName);

        /*
         * Dangerous elements are removed completely, including
         * everything contained inside them.
         */
        if (in_array($tag, $blockedTags, true)) {
            $child->parentNode?->removeChild($child);
            continue;
        }

        /*
         * Unsupported but non-dangerous elements lose the element
         * itself while preserving their contents.
         *
         * Example:
         *
         *     <font>Hello</font>
         *
         * becomes:
         *
         *     Hello
         */
        if (!in_array($tag, $allowedTags, true)) {
            unwrapHtmlElement($child);

            // Its children have now been moved into the parent,
            // so sanitize those children as well.
            sanitizeHtmlNode($node, $allowedTags, $blockedTags);

            continue;
        }

        /*
         * No attributes are currently supported.
         *
         * This automatically removes things such as:
         *     onclick
         *     style
         *     class
         *     id
         *     src
         *     href
         */
        while ($child->attributes->length > 0) {
            $attribute = $child->attributes->item(0);

            if ($attribute !== null) {
                $child->removeAttributeNode($attribute);
            }
        }

        sanitizeHtmlNode($child, $allowedTags, $blockedTags);
    }
}

/**
 * Removes an HTML element while preserving its children.
 *
 * Example:
 *
 *     <font>Hello <strong>world</strong></font>
 *
 * becomes:
 *
 *     Hello <strong>world</strong>
 */
function unwrapHtmlElement(DOMElement $element): void
{
    $parent = $element->parentNode;

    if ($parent === null) {
        return;
    }

    while ($element->firstChild !== null) {
        $parent->insertBefore($element->firstChild, $element);
    }

    $parent->removeChild($element);
}