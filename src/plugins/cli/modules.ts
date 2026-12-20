import { abbrTitlesModule } from '../abbrs/abbrs.injector.module.ts';
import { abbrsModule } from '../abbrs/abbrs.module.ts';
import { breadcrumbModule } from '../breadcrumb/breadcrumb.module.ts';
import { commentsModule } from '../comments/comments.module.ts';

import { periodicStatModule } from '../reportPeriodicStat/periodicStat.module.ts';
import { periodicTableModule } from '../reportPeriodicTable/periodicTable.module.ts';
import { periodicTableContextModule } from '../reportPeriodicTableContext/periodicTableContext.module.ts';
import { periodicTableHelpTagModule } from '../reportPeriodicTableHelpTag/periodicTableHelpTag.module.ts';

import { footnoteListModule } from '../reportFootnoteList/footnoteList.module.ts';

import { contexttagsModule } from '../context-tags/context-tags.module.ts';
import { contextsModule } from '../contexts/contexts.module.ts';
import { buildPageLegendModule } from '../docs-registry/build-page-legend/build-page-legend.module.ts';
import { collectCatalogModule } from '../docs-registry/collect-catalog/collect-catalog.module.ts';
import { emitFeatureMapModule } from '../docs-registry/emit-feature-map/emit-feature-map.module.ts';
import { featureMapInjectModule } from '../docs-registry/emit-feature-map/feature-map.injector.module.ts';
import { emitModulesTableModule } from '../docs-registry/emit-modules-table/emit-modules-table.module.ts';
import { renderModulesModule } from '../docs-registry/render-modules/render-modules.module.ts';
import { createFigureContentModule } from '../figures/figures.module.ts';
import { footnoteAnchorsModule } from '../footnoteAnchors/footnoteAnchors.module.ts';
import { footnoteNumberingModule } from '../footnoteNumbering/footnoteNumbering.module.ts';
import { gostsInjectModule } from '../gosts/gosts.injector.module.ts';
import { gostsModule } from '../gosts/gosts.module.ts';
import { helpMapModule } from '../helpMap/helpmap.module.ts';
import { helptagsModule } from '../helptags/helptags.module.ts';
import { jsonToMdTableModule } from '../json-to-md/json-to-md.module.ts';
import { reindexFiguresModule } from '../reindexer/reindexer.figures.module.ts';
import { reindexFootnotesModule } from '../reindexer/reindexer.footnotes.module.ts';
import { ganttFixScrollModule } from '../roadMap/ganttFixScroll.module.ts';
import { roadMapModule } from '../roadMap/roadMap.module.ts';
import { termTitlesModule } from '../terms/terms.injector.module.ts';
import { termsModule } from '../terms/terms.module.ts';
import { tocCleanModeModule } from '../tocCleanMode/tocCleanMode.module.ts';
import { cleanBuildModule } from './cleanBuild.module.ts';
import { cleanupServiceFilesModule } from './cleanupServiceFiles.module.ts';
import { copyMdeditFixesModule } from './copyMdeditFixes.module.ts';
import { diplodocBuildModule } from './diplodocBuild.module.ts';
import { CommandRegistry } from './registry.ts';
import { contentAppendModule } from '../content/content.append.module.ts';
import { sectionAddModule } from '../section/section.add.module.ts';
import { sectionRenameModule } from '../section/section.rename.module.ts';
import { sectionMoveModule } from '../section/section.move.module.ts';
import { sectionDeleteModule } from '../section/section.delete.module.ts';
import { helptagUpdateModule } from '../helptag/helptag.update.module.ts';
import { helptagDeleteModule } from '../helptag/helptag.delete.module.ts';
import { contextUpdateModule } from '../context/context.update.module.ts';
import { contextDeleteModule } from '../context/context.delete.module.ts';
import { contextGenerateModule } from '../context/context.generate.module.ts';
import { contextWipeModule } from '../context/context.wipe.module.ts';
import { linterLinksModule } from '../linter/linter.links.module.ts';
import { linterAbbrsModule } from '../linter/linter.abbrs.module.ts';
import { linterTermsModule } from '../linter/linter.terms.module.ts';
import { linkCopyModule } from '../clipboard/link.copy.module.ts';
import { imagePasteModule } from '../clipboard/image.paste.module.ts';
import { reindexDirectoriesModule } from '../reindexer/reindexer.directories.module.ts';
import { linkPasteModule } from '../link/link.paste.module.ts';
import { termAddModule } from '../terms/term.add.module.ts';
import { termGenerateModule } from '../terms/term.generate.module.ts';
import { gostAddModule } from '../gosts/gost.add.module.ts';
import { gostInsertModule } from '../gosts/gost.insert.module.ts';
import { contentMoveModule } from '../content/content.move.module.ts';
import { contentDuplicateModule } from '../content/content.duplicate.module.ts';
import { linkAddAnchorModule } from '../link/link.addAnchor.module.ts';
import { footnoteAddModule } from '../footnote/footnote.add.module.ts';
import { imagePasteListModule } from '../clipboard/image.paste.list.module.ts';

import { fileDeleteModule } from '../file/file.delete.module.ts';
import { smartDeleteModule } from '../smart/smart.delete.module.ts';
import { yamlFormatModule } from '../yaml/yaml.format.module.ts';
import { installScriptsModule } from '../installer/install.scripts.module.ts';
import { miniTocLevelsModule } from '../miniTocLevels/miniTocLevels.module.ts';
import { linterYamlModule } from '../linter/linter.yaml.module.ts';
import { sectionConvertToSectionModule } from '../section/section.convert.toSection.module.ts'

export function createRegistry(): CommandRegistry {
  const r = new CommandRegistry();
  // Wave 2
  r.register(collectCatalogModule);
  r.register(buildPageLegendModule);
  r.register(renderModulesModule);
  r.register(emitModulesTableModule);
  r.register(emitFeatureMapModule);
  // Wave 5.1
  r.register(reindexFiguresModule);
  r.register(reindexFootnotesModule);
  r.register(createFigureContentModule);
  r.register(jsonToMdTableModule);
  // Wave 5.2
  r.register(helpMapModule);
  r.register(abbrsModule);
  r.register(termsModule);
  r.register(gostsModule);
  r.register(abbrTitlesModule);
  r.register(termTitlesModule);
  r.register(gostsInjectModule);
  // Wave 5.3
  r.register(contextsModule);
  r.register(helptagsModule);
  r.register(contexttagsModule);
  r.register(footnoteAnchorsModule);
  r.register(footnoteNumberingModule);
  r.register(footnoteListModule);
  r.register(tocCleanModeModule);
  // Wave 5.4
  r.register(featureMapInjectModule);
  r.register(breadcrumbModule);
  r.register(commentsModule);
  r.register(ganttFixScrollModule);
  r.register(periodicStatModule);
  r.register(periodicTableModule);
  r.register(periodicTableHelpTagModule);
  r.register(periodicTableContextModule);
  r.register(roadMapModule);
  // Wave 6
  r.register(cleanBuildModule);
  r.register(diplodocBuildModule);
  r.register(copyMdeditFixesModule);
  r.register(cleanupServiceFilesModule);
  // ux - section
  r.register(contentAppendModule);
  r.register(sectionAddModule);
  r.register(sectionRenameModule);
  r.register(sectionMoveModule);
  r.register(sectionDeleteModule);
  r.register(sectionConvertToSectionModule);
  //helptag
  r.register(helptagUpdateModule);
  r.register(helptagDeleteModule);
  //contexts
  r.register(contextUpdateModule);
  r.register(contextDeleteModule);
  r.register(contextGenerateModule);
  r.register(contextWipeModule);
  //linter
  r.register(linterLinksModule);
  r.register(linterAbbrsModule);
  r.register(linterTermsModule);
  //clipboard
  r.register(linkCopyModule);
  r.register(imagePasteModule);
  //reindex
  r.register(reindexDirectoriesModule);
  //link
  r.register(linkPasteModule);
  //terms
  r.register(termAddModule);
  r.register(termGenerateModule);
  //gost
  r.register(gostAddModule);
  r.register(gostInsertModule);
  //content: move, dublicate
  r.register(contentMoveModule);
  r.register(contentDuplicateModule);
  r.register(linkAddAnchorModule);
  r.register(footnoteAddModule);
  r.register(imagePasteListModule);

  r.register(fileDeleteModule);
  r.register(smartDeleteModule);
  r.register(yamlFormatModule);
  r.register(installScriptsModule);
  r.register(miniTocLevelsModule);

  r.register(linterYamlModule);
  return r;
}