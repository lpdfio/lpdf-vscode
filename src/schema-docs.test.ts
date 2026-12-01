import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildSchemaDocs, ElementDoc, findElement, GLOBAL_SCOPE, SchemaDocs, SchemaDocsError } from './schema-docs';

// The XSD that ships in the extension, so these tests also pin what the schema says today.
const docs: SchemaDocs = buildSchemaDocs(fs.readFileSync(path.join(__dirname, '..', 'schema', 'lpdf.xsd'), 'utf8'));

function element(name: string, scope?: string): ElementDoc {
    const found = findElement(docs, name, scope);
    if (!found) { throw new Error(`No element ${name} in the schema docs`); }
    return found;
}

function attributeNames(name: string, scope?: string): string[] {
    return element(name, scope).attributes.map(attribute => attribute.name);
}

function attribute(elementName: string, attributeName: string, scope?: string) {
    const found = element(elementName, scope).attributes.find(candidate => candidate.name === attributeName);
    if (!found) { throw new Error(`No attribute ${attributeName} on ${elementName}`); }
    return found;
}

describe('buildSchemaDocs', () => {
    it('gives an attribute the values of its enumerated type', () => {
        const gap = attribute('column', 'gap');
        expect(gap.type.name).toBe('TokenScaleOrPt');
        expect(gap.type.values).toEqual(['xs', 's', 'm', 'l', 'xl', 'xxl']);
        expect(gap.type.open).toBe(true);
        expect(gap.type.hint).toContain('slot, alias of a slot, or explicit length');
    });

    it('resolves a type declared after the first place it is used', () => {
        // HeightValue is a union with HeightMode, which the schema declares below it, and with
        // TokenScale, the slots a height takes from the tokens.
        expect(attribute('column', 'height').type.values).toEqual(['full', 'fill', 'xs', 's', 'm', 'l', 'xl', 'xxl']);
    });

    it('leaves the hint off a type that is only an enumeration', () => {
        const align = attribute('column', 'align');
        expect(align.type.values).toEqual(['start', 'center', 'end', 'stretch']);
        expect(align.type.open).toBe(false);
        expect(align.type.hint).toBeUndefined();
    });

    it('reads an enumeration written inline on the attribute, which has no type name', () => {
        const inline = '<xs:schema xmlns:xs="x"><xs:element name="a"><xs:complexType><xs:attribute name="b"><xs:simpleType>'
            + '<xs:restriction base="xs:string"><xs:enumeration value="x"/><xs:enumeration value="y"/></xs:restriction>'
            + '</xs:simpleType></xs:attribute></xs:complexType></xs:element></xs:schema>';
        const b = findElement(buildSchemaDocs(inline), 'a')?.attributes[0];
        expect(b?.type.values).toEqual(['x', 'y']);
        expect(b?.type.name).toBe('');
    });

    it('names an enumeration the schema gives a type, as every closed enumeration has one', () => {
        const barcodeType = attribute('barcode', 'type');
        // The first values, in the schema's order: the list grows as types are added.
        expect(barcodeType.type.values.slice(0, 3)).toEqual(['qr', 'code128', 'ean13']);
        expect(barcodeType.type.name).toBe('BarcodeType');
        expect(attribute('barcode', 'ec').type.values).toEqual(['L', 'M', 'Q', 'H', '0', '1', '2', '3', '4', '5', '6', '7', '8']);
        expect(attribute('barcode', 'ec').type.name).toBe('EcLevel');
    });

    it('treats a boolean as true or false', () => {
        expect(attribute('column', 'debug').type).toMatchObject({ name: 'Boolean', values: ['true', 'false'], open: false });
    });

    it('reads numeric ranges', () => {
        expect(attribute('layer', 'opacity').type).toMatchObject({ name: 'OpacityValue', range: '0–1' });
        expect(attribute('grid', 'cols').type).toMatchObject({ name: 'positive integer', range: '1–12' });
        expect(attribute('text-at', 'max-lines').type.range).toBe('≥ 1');
    });

    it('marks required attributes', () => {
        const required = (name: string, scope?: string): string[] =>
            element(name, scope).attributes.filter(candidate => candidate.required).map(candidate => candidate.name);
        expect(required('barcode')).toEqual(['type', 'data']);
        expect(required('table')).toEqual(['cols']);
        expect(required('region', 'layout')).toEqual(['pin']);
        expect(required('column')).toEqual([]);
    });

    it('follows attribute groups, and leaves gap off frame', () => {
        expect(attributeNames('column')).toContain('gap');
        expect(attributeNames('frame')).not.toContain('gap');
        expect(attributeNames('frame')).toContain('padding');
    });

    it('records which attribute group each attribute came from, the innermost where groups nest', () => {
        const from = (group: string) => element('column').attributes.filter(candidate => candidate.group === group).map(candidate => candidate.name);
        expect(from('DataBindingAttrs')).toEqual(['data-source']);
        expect(from('DataConditionAttrs')).toEqual(['data-if', 'data-if-not']);
        expect(attributeNames('column')).not.toContain('data-value');
    });

    it('keeps the text of a layer, text-at, apart from the text of the layout', () => {
        expect(attributeNames('text')).toContain('width');
        expect(attributeNames('text')).not.toContain('x');
        expect(attributeNames('text-at')).toEqual(expect.arrayContaining(['x', 'y', 'anchor', 'width']));
        expect(element('text').scope).toBe(GLOBAL_SCOPE);
        expect(element('text-at').scope).toBe(GLOBAL_SCOPE);
    });

    it('files elements declared inside another under that element', () => {
        expect(element('region', 'layout').scope).toBe('layout');
        expect(element('grid', 'tokens').scope).toBe('tokens');
        expect(element('grid').scope).toBe(GLOBAL_SCOPE);
        expect(element('h1', 'markdown').scope).toBe('markdown');
        expect(element('series', 'chart').scope).toBe('chart');
        expect(element('value', 'chart').scope).toBe('chart');
        expect([...docs.scopes].sort()).toEqual(['chart', 'layout', 'markdown', 'tokens']);
    });

    it('reads the attributes and the text of an element with simple content, as a chart\'s value has', () => {
        expect(attributeNames('value', 'chart')).toEqual(['data-value', 'data-source', 'data-if', 'data-if-not']);
        expect(element('value', 'chart').text).toBe(true);
        expect(element('value', 'chart').children).toEqual([]);
    });

    it('tells the rules of a markdown from the elements of the layout that share their names', () => {
        for (const name of ['code', 'li', 'table', 'td']) {
            expect(element(name).scope, name).toBe(GLOBAL_SCOPE);
            expect(element(name, 'markdown').scope, name).toBe('markdown');
        }
        expect(attributeNames('li', 'markdown')).toEqual(expect.arrayContaining(['indent', 'bullet', 'gap', 'padding']));
        expect(attributeNames('li', 'markdown')).not.toContain('height');
        expect(attributeNames('quote', 'markdown')).toEqual(expect.arrayContaining(['bar-color', 'bar-width']));
        expect(attributeNames('markdown')).toEqual(expect.arrayContaining(['margin', 'gap', 'bookmarks', 'font']));
        expect(element('markdown').children.map(child => child.name)).toEqual(['markdown-styles', 'markdown-content']);
        expect(element('markdown-content', 'markdown').text).toBe(true);
    });

    it('names the type of the number of heading levels a markdown bookmarks', () => {
        const bookmarks = element('markdown').attributes.find(candidate => candidate.name === 'bookmarks');
        expect(bookmarks?.type.name).toBe('MarkdownBookmarks');
        expect(bookmarks?.type.range).toBe('≤ 6');
    });

    it('declares a layer and what is in it at the top, so they have no scope', () => {
        for (const name of ['layer', 'rect', 'circle', 'ellipse', 'line', 'path', 'text-at', 'img-at', 'barcode-at']) {
            expect(element(name).scope, name).toBe(GLOBAL_SCOPE);
        }
    });

    it('gives the token rows the attributes of TokenScaleRow', () => {
        expect(attributeNames('space', 'tokens')).toEqual(['xs', 's', 'm', 'l', 'xl', 'xxl']);
    });

    it('describes what an element may contain', () => {
        expect(element('frame').children).toEqual([{ name: 'LayoutContent', kind: 'group', many: false }]);
        expect(element('column').children).toEqual([{ name: 'LayoutContent', kind: 'group', many: true }]);
        expect(element('table').children.map(child => child.name)).toEqual(['thead', 'tr']);
        expect(element('divider').children).toEqual([]);
    });

    it('lists each child of section once, though the schema names layout and layer twice, once for each order', () => {
        expect(element('section').children.map(child => child.name)).toEqual(['bookmark', 'layer', 'layout', 'markdown']);
    });

    it('keeps layout and layer inside a section: document holds only meta, output, attachments and sections', () => {
        expect(element('document').children.map(child => child.name)).toEqual(['meta', 'output', 'attachments', 'section']);
        expect(element('attachments').children.map(child => child.name)).toEqual(['file']);
    });

    it('reads a list of values, which allow on output takes', () => {
        const allow = attribute('output', 'allow');
        expect(allow.type.name).toBe('Permissions');
        expect(allow.type.list).toBe(true);
        expect(allow.type.values).toEqual(['all', 'print', 'modify', 'copy', 'annotate', 'fill-forms', 'accessibility', 'assemble']);
        expect(allow.type.open).toBe(false);
        expect(attribute('output', 'encrypt').type.values).toEqual(['aes-256', 'rc4-128']);
    });

    it('flags elements that hold text', () => {
        expect(element('text').text).toBe(true);
        expect(element('span').text).toBe(true);
        expect(element('column').text).toBe(false);
    });

    it('rejects a schema that refers to an undefined type', () => {
        const broken = '<xs:schema xmlns:xs="x"><xs:element name="a"><xs:complexType><xs:attribute name="b" type="Missing"/></xs:complexType></xs:element></xs:schema>';
        expect(() => buildSchemaDocs(broken)).toThrow(SchemaDocsError);
    });

    it('rejects a document that is not a schema', () => {
        expect(() => buildSchemaDocs('<lpdf version="1"/>')).toThrow(SchemaDocsError);
    });
});

describe('findElement', () => {
    it('falls back to the global element when the scope has none', () => {
        expect(findElement(docs, 'column', 'layout')?.scope).toBe(GLOBAL_SCOPE);
    });

    it('falls back to any element of that name', () => {
        // A region written outside a layout is a validation error, but still has docs.
        expect(findElement(docs, 'region')?.scope).toBe('layout');
    });

    it('returns nothing for an unknown name', () => {
        expect(findElement(docs, 'nonsense')).toBeUndefined();
    });
});
