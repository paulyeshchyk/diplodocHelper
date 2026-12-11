// src/plugins/utils/md-inline/md.format.engine.ts
import type { FormatKey } from '../yaml-inline/format-detect.types.ts';
import { Yaml_Toggle_Format } from '../yaml-inline/toggle-format.ts';
import type { ToggleResult } from '../yaml-inline/toggle-format.types.ts';
import { Md_Analyze_Context, type FormatSyntaxMode } from './md.context.ts';
import { Md_Toggle_Format } from './md.toggle-format.ts';

export interface MdFormatRunResult extends ToggleResult {
  readonly syntaxMode: FormatSyntaxMode;
}

export class Md_Format_Engine {
  static run(
    text: string,
    startOffset: number,
    endOffset: number,
    formatKey: FormatKey,
  ): MdFormatRunResult {
    const ctx = Md_Analyze_Context.analyze(text, startOffset, endOffset);
    if (!ctx.ok) {
      throw new Error(`md.format: ${ctx.reason}`);
    }

    const toggleResult =
      ctx.mode === 'html'
        ? Yaml_Toggle_Format.toggle(text, startOffset, endOffset, formatKey)
        : Md_Toggle_Format.toggle(text, startOffset, endOffset, formatKey);

    return {
      ...toggleResult,
      syntaxMode: ctx.mode,
    };
  }
}