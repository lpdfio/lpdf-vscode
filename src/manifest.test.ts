import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const manifest = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8')) as {
  contributes: {
    chatSkills: { path: string; when?: string }[];
    commands: { command: string; title: string }[];
    menus: Record<string, { command: string; when?: string; group?: string }[]>;
    configuration: { properties: Record<string, { type: string; enum?: string[]; default?: string; scope?: string }> };
  };
};
const extensionSource = readFileSync(join(__dirname, 'extension.ts'), 'utf8');

describe('the agent skill in the manifest', () => {
  // The folder comes from core with the engine (make build-vscode, and the workflows' "Download agent skill"), and
  // VS Code loads a skill only from a folder named as the skill's `name`: lpdf.
  it('contributes the skill for every chat, with no when clause', () => {
    expect(manifest.contributes.chatSkills).toEqual([{ path: './skills/lpdf/SKILL.md' }]);
  });
});

describe('the Markdown preview in the manifest', () => {
  const entries = manifest.contributes.menus['explorer/context'].filter(e => e.when === 'resourceLangId == markdown');

  it('has the commands for the styles, the Lpdf document and the linked file that the extension registers', () => {
    for (const name of [
      'linkMarkdownStyles', 'unlinkMarkdownStyles',
      'createLpdfDocument', 'unlinkLpdfDocument', 'linkMarkdownFile', 'unlinkMarkdownFile',
    ]) {
      expect(manifest.contributes.commands.some(c => c.command === `lpdf.${name}`), name).toBe(true);
      expect(extensionSource).toContain(`registerCommand('lpdf.${name}'`);
    }
  });

  it('offers preview, export, the styles and the Lpdf document on a .md file in the Explorer, each in a group of its own', () => {
    expect(entries.map(e => e.command)).toEqual([
      'lpdf.previewPdf', 'lpdf.exportPdf',
      'lpdf.linkMarkdownStyles', 'lpdf.createLpdfDocument',
    ]);
    expect(new Set(entries.map(e => e.group)).size).toBe(entries.length);
  });

  it('opens a linked file from its lens in a tab beside the file it is linked to, not over it', () => {
    expect(extensionSource).toContain(`registerCommand('lpdf.openLinkedFile'`);
    expect(extensionSource).not.toContain(`'vscode.open'`);
  });

  it('has no command for a template, since the Lpdf document is the template', () => {
    expect(manifest.contributes.commands.filter(c => /template/i.test(c.command))).toEqual([]);
    expect(extensionSource).not.toMatch(/Template'/);
  });

  it('shows the preview button on a .md file in the editor title', () => {
    const button = manifest.contributes.menus['editor/title'].find(e => e.when === 'resourceLangId == markdown');
    expect(button?.command).toBe('lpdf.previewPdf');
  });

  it('wakes up on Markdown, as it does on XML', () => {
    const activation = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8')) as { activationEvents: string[] };
    expect(activation.activationEvents).toContain('onLanguage:markdown');
  });
});

describe('the encryption in the manifest', () => {
  it('has no command and no setting of its own: Export PDF encrypts what the document asks to', () => {
    expect(manifest.contributes.commands.filter(c => /encrypt/i.test(c.command + c.title))).toEqual([]);
    expect(Object.values(manifest.contributes.menus).flat().filter(e => /encrypt/i.test(e.command))).toEqual([]);
    expect(Object.keys(manifest.contributes.configuration.properties).filter(key => /encrypt/i.test(key))).toEqual([]);
    expect(extensionSource).not.toMatch(/encrypt/i);
  });
});

describe('the PDF compare commands in the manifest', () => {
  const pdfEntries = (menu: string, command: string) =>
    manifest.contributes.menus[menu].filter(e => e.command === command && e.when === 'resourceExtname == .pdf');

  it('has Compare PDF with HEAD and Compare PDF with branch..., both registered by the extension', () => {
    expect(manifest.contributes.commands.find(c => c.command === 'lpdf.diffPdf')?.title).toBe('Lpdf: Compare PDF with HEAD');
    expect(manifest.contributes.commands.find(c => c.command === 'lpdf.diffPdfWithRef')?.title).toBe('Lpdf: Compare PDF with branch...');
    expect(extensionSource).toContain(`registerCommand('lpdf.diffPdf'`);
    expect(extensionSource).toContain(`registerCommand('lpdf.diffPdfWithRef'`);
  });

  it('offers the branch compare on a PDF in the Explorer and in the ... menu of its tab, right after the HEAD compare', () => {
    for (const menu of ['explorer/context', 'editor/title']) {
      const [head] = pdfEntries(menu, 'lpdf.diffPdf');
      const [branch] = pdfEntries(menu, 'lpdf.diffPdfWithRef');
      expect(head, menu).toBeDefined();
      expect(branch, menu).toBeDefined();
      const [headGroup, headOrder] = (head.group ?? '').split('@');
      const [branchGroup, branchOrder] = (branch.group ?? '').split('@');
      expect(branchGroup, menu).toBe(headGroup);
      expect(Number(branchOrder), menu).toBe(Number(headOrder) + 1);
    }
  });

  it('keeps both out of the navigation group of a tab, so they are in its ... menu and not buttons', () => {
    const groups = manifest.contributes.menus['editor/title']
      .filter(e => e.command.startsWith('lpdf.diffPdf'))
      .map(e => e.group);
    expect(groups.every(g => !g?.startsWith('navigation'))).toBe(true);
  });
});

describe('the Generate commands in the manifest', () => {
  const codegenSource = readFileSync(join(__dirname, 'codegen.ts'), 'utf8');
  const languages = [
    { command: 'lpdf.generateTs', title: 'Lpdf: Generate JavaScript from XML', label: 'JavaScript', target: 'js' },
    { command: 'lpdf.generatePy', title: 'Lpdf: Generate Python from XML', label: 'Python', target: 'python' },
    { command: 'lpdf.generateJava', title: 'Lpdf: Generate Java from XML', label: 'Java', target: 'java' },
    { command: 'lpdf.generateCs', title: 'Lpdf: Generate C# from XML', label: 'C#', target: 'dotnet' },
    { command: 'lpdf.generatePhp', title: 'Lpdf: Generate PHP from XML', label: 'PHP', target: 'php' },
  ];

  it('has a command for each language, Java among them, each generating its own target', () => {
    const commands = manifest.contributes.commands.filter(c => c.command.startsWith('lpdf.generate') && c.command !== 'lpdf.generateHere');
    expect(commands).toEqual(languages.map(({ command, title }) => ({ command, title })));
    for (const { command, target } of languages) {
      expect(codegenSource, command).toMatch(new RegExp(`registerCommand\\('${command.replace('.', '\\.')}',.*runCodegen\\(ext, u, '${target}'\\)`));
    }
  });

  it('offers the same languages, in the same order, in the picker of Generate Code', () => {
    expect([...codegenSource.matchAll(/\{ label: '([^']+)'/g)].map(m => m[1])).toEqual(languages.map(l => l.label));
  });
});
