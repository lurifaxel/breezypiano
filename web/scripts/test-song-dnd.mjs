import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { startBrowser, captureResponsive, closeAiCoach } from './browser-harness.mjs';
import GIFEncoder from 'gif-encoder-2';
import { PNG } from 'pngjs';

const harness = await startBrowser('song-dnd');
const { browser, baseUrl, outputDir } = harness;
const shardArgument = process.argv.indexOf('--shard');
const shard = shardArgument >= 0 ? process.argv[shardArgument + 1] : 'all';
if (!['all', 'core', 'multiline', 'regressions'].includes(shard)) throw new Error('Unknown DND shard: ' + shard);
const includeCore = shard !== 'regressions' && shard !== 'multiline';
const includeMultiline = shard !== 'regressions';
const includeRegressions = shard !== 'core' && shard !== 'multiline';

try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  const section = page.locator('[data-section-id="dnd-section"]');
  if (includeMultiline) await verifyMultilineReordering(page, section);
  if (includeCore) {
  await seedSongPage(page);
  await verifyReverseDrag(page, section);
  await seedSongPage(page, undefined, 'C Am F G', { chordRowBreaks: [2] });
  const multiLineRows = section.locator('[data-chord-row]');
  const topLineSource = multiLineRows.nth(0).locator('[data-lane-item]').nth(1);
  const topLineTarget = multiLineRows.nth(0).locator('[data-lane-item]').nth(0);
  await topLineSource.dragTo(topLineTarget, { targetPosition: { x: 2, y: 10 } });
  const topLineOrder = await multiLineRows.nth(0).locator('[data-lane-item] button').allTextContents();
  const bottomLineOrder = await multiLineRows.nth(1).locator('[data-lane-item] button').allTextContents();
  if (topLineOrder.map(normalize).filter(Boolean).join(' ') !== 'Am C' || bottomLineOrder.map(normalize).filter(Boolean).join(' ') !== 'F G') {
    throw new Error(`SONG-DND-017: unexpected row orders ${topLineOrder.join('|')} / ${bottomLineOrder.join('|')}`);
  }
  await seedSongPage(page, undefined, 'C Am F G Dm Em', { chordRowBreaks: [2, 4] });
  const bottomRow = section.locator('[data-chord-row]').nth(2);
  await bottomRow.locator('[data-lane-item]').nth(1).dragTo(bottomRow.locator('[data-lane-item]').nth(0), { targetPosition: { x: 2, y: 10 } });
  const rowOrders = await section.locator('[data-chord-row]').evaluateAll((rows) => rows.map((row) => [...row.querySelectorAll(':scope > div [data-lane-item]')].map((item) => item.querySelector('button')?.textContent?.trim()).filter(Boolean).join(' ')));
  if (rowOrders.join('|') !== 'C Am|F G|Em Dm') throw new Error(`SONG-DND-018: bottom-row reorder changed row ownership: ${rowOrders.join('|')}`);
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/song-dnd-bottom-row-reordered.png`, fullPage: true });
  await seedSongPage(page, undefined, 'C Am F G Dm Em', { chordRowBreaks: [2, 4] });
  const crossRowSource = section.locator('[data-chord-row]').nth(0).locator('[data-lane-item]').nth(0);
  const crossRowTarget = section.locator('[data-chord-row]').nth(2).locator('[data-lane-item]').nth(0);
  const crossRowTargetBounds = await crossRowTarget.boundingBox();
  if (!crossRowTargetBounds) throw new Error('SONG-DND-019: cross-row target has no layout bounds');
  await crossRowSource.dragTo(crossRowTarget, { targetPosition: { x: crossRowTargetBounds.width * 0.52, y: crossRowTargetBounds.height / 2 } });
  const crossRowOrders = await section.locator('[data-chord-row]').evaluateAll((rows) => rows.map((row) => [...row.querySelectorAll(':scope > div [data-lane-item]')].map((item) => item.querySelector('button')?.textContent?.trim()).filter(Boolean).join(' ')));
  if (crossRowOrders.join('|') !== 'Am|F G|Dm C Em') throw new Error(`SONG-DND-019: cross-row chord drop failed: ${crossRowOrders.join('|')}`);
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/song-dnd-cross-row-reordered.png`, fullPage: true });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Drag Test', { exact: true }).waitFor();
  const persistedCrossRowOrders = await section.locator('[data-chord-row]').evaluateAll((rows) => rows.map((row) => [...row.querySelectorAll(':scope > div [data-lane-item]')].map((item) => item.querySelector('button')?.textContent?.trim()).filter(Boolean).join(' ')));
  if (persistedCrossRowOrders.join('|') !== 'Am|F G|Dm C Em') throw new Error(`SONG-DND-019: cross-row reorder did not persist: ${persistedCrossRowOrders.join('|')}`);
  await seedSongPage(page);
  const singleChords = section.locator('span[draggable="true"]');
  const repeatControl = section.getByRole('combobox', { name: 'Repeat section Verse' });
  const repeatValues = await repeatControl.locator('option').evaluateAll((options) => options.map((option) => option.getAttribute('value')));
  if (repeatValues.join(',') !== '1,2,3,4,5,6,7,8') throw new Error(`Repeat control values are incomplete: ${repeatValues.join(',')}`);
  if ((await repeatControl.getAttribute('class'))?.includes('bg-amber-300/10')) throw new Error('Repeat control looks selected when idle');
  if (await section.getByRole('button', { name: 'Play Verse chords' }).count() !== 1) {
    throw new Error('Song section must have exactly one speaker control');
  }
  if (await section.getByRole('button', { name: /Play .* chord/i }).count() !== 1) {
    throw new Error('Individual chords and groups must not have speaker controls');
  }
  if (await section.getByTestId('left-hand-group').count() !== 0 || await section.getByTestId('right-hand-group').count() !== 0) {
    throw new Error('Single chords must not render grouping boxes');
  }
  if (/\b(left|right|L|R)\b/i.test(normalize(await section.innerText()))) {
    throw new Error('Chord grouping must be implicit without hand labels');
  }
  const firstChord = singleChords.first();
  const firstChordBounds = await firstChord.boundingBox();
  const firstRemove = section.getByRole('button', { name: 'Remove C', exact: true });
  const firstRemoveBounds = await firstRemove.boundingBox();
  if (!firstChordBounds || !firstRemoveBounds) throw new Error('SONG-CHORD-REMOVE-001: chord remove control has no layout bounds');
  const overlapWidth = Math.min(firstChordBounds.x + firstChordBounds.width, firstRemoveBounds.x + firstRemoveBounds.width) - Math.max(firstChordBounds.x, firstRemoveBounds.x);
  const overlapHeight = Math.min(firstChordBounds.y + firstChordBounds.height, firstRemoveBounds.y + firstRemoveBounds.height) - Math.max(firstChordBounds.y, firstRemoveBounds.y);
  if (overlapWidth < firstRemoveBounds.width * 0.65 || overlapWidth > firstRemoveBounds.width * 0.98 || overlapHeight < firstRemoveBounds.height * 0.65 || overlapHeight > firstRemoveBounds.height * 0.98) {
    throw new Error(`SONG-CHORD-REMOVE-001: remove control does not overlap the chord corner enough (x=${overlapWidth}/${firstRemoveBounds.width}, y=${overlapHeight}/${firstRemoveBounds.height})`);
  }
  console.log('  ✓ SONG-CHORD-REMOVE-001: remove control overlaps the chord corner');
  await page.addStyleTag({ content: '[aria-label^="Remove "] { opacity: 1 !important; }' });
  await page.screenshot({
    path: `${outputDir}/song-dnd-chord-remove-closeup.png`,
    clip: {
      x: Math.max(0, Math.min(firstChordBounds.x, firstRemoveBounds.x) - 20),
      y: Math.max(0, Math.min(firstChordBounds.y, firstRemoveBounds.y) - 20),
      width: Math.max(firstChordBounds.x + firstChordBounds.width, firstRemoveBounds.x + firstRemoveBounds.width) - Math.min(firstChordBounds.x, firstRemoveBounds.x) + 40,
      height: Math.max(firstChordBounds.y + firstChordBounds.height, firstRemoveBounds.y + firstRemoveBounds.height) - Math.min(firstChordBounds.y, firstRemoveBounds.y) + 40,
    },
  });
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await firstRemove.screenshot({ path: `${outputDir}/song-dnd-remove-control.png` });
  await page.screenshot({ path: `${outputDir}/song-dnd-01-initial.png`, fullPage: true });
  await captureGifFrame(page, outputDir, '01-initial', '1. Initial: single chords');
  await singleChords.nth(1).dragTo(singleChords.nth(0));
  await page.getByTestId('left-hand-group').waitFor({ timeout: 3000 });
  if (normalize(await page.getByTestId('left-hand-group').innerText()) !== 'C Am') {
    throw new Error('Dragging a chord onto a single chord did not create the expected group');
  }
  if (await section.getByRole('button', { name: /Play .* chord/i }).count() !== 1) {
    throw new Error('Grouping chords must not add speaker controls');
  }
  await page.screenshot({ path: `${outputDir}/song-dnd-02-group-created.png`, fullPage: true });
  await captureGifFrame(page, outputDir, '02-group-created', '2. Drop Am onto C: group created');

  const previewTransfer = await page.evaluateHandle(() => new DataTransfer());
  const previewSourceLocator = section.locator('span[draggable="true"]').filter({ hasText: 'G' });
  const previewTargetLocator = section.locator('span[draggable="true"]').filter({ hasText: 'F' });
  await previewSourceLocator.dispatchEvent('dragstart', { dataTransfer: previewTransfer });
  const previewTargetBounds = await previewTargetLocator.boundingBox();
  if (!previewTargetBounds) throw new Error('Preview target has no layout bounds');
  await page.evaluate((bounds) => {
    const section = document.querySelector('[data-section-id="dnd-section"]');
    const source = [...section.querySelectorAll('span[draggable="true"]')].find((item) => item.innerText.trim() === 'G');
    const target = [...section.querySelectorAll('span[draggable="true"]')].find((item) => item.innerText.trim() === 'F');
    if (!source || !target) throw new Error('Preview fixture chords were not found');
    target.dispatchEvent(new DragEvent('dragover', {
      bubbles: true,
      cancelable: true,
      clientX: bounds.x + bounds.width / 2,
      clientY: bounds.y + bounds.height / 2,
    }));
  }, previewTargetBounds);
  await page.waitForTimeout(200);
  const prematurePreview = await page.evaluate(() => [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
    .find((item) => item.innerText.trim() === 'F')?.getAttribute('data-drag-preview'));
  if (prematurePreview === 'group') {
    throw new Error(`SONG-DND-012: grouping preview appeared before 450 ms delay: ${prematurePreview}`);
  }
  await page.waitForFunction(() => [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
    .find((item) => item.innerText.trim() === 'F')?.getAttribute('data-drag-preview') === 'group', undefined, { timeout: 3000 });
  console.log('  ✓ SONG-DND-012: grouping preview is delayed by 450 ms');
  const previewSource = section.locator('span[draggable="true"]').filter({ hasText: 'G' });
  if ((await previewSource.getAttribute('class'))?.includes('hidden')) {
    throw new Error('Grouping preview hid the dragged source before a reorder was selected');
  }
  const reorderTargetBounds = await previewTargetLocator.boundingBox();
  if (!reorderTargetBounds) throw new Error('Preview target disappeared');
  const laneWidthBeforePreview = (await section.locator('[data-chord-lane]').boundingBox())?.width;
  await page.evaluate((bounds) => {
    const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'F');
    if (!target) throw new Error('Preview target disappeared');
    target.dispatchEvent(new DragEvent('dragover', {
      bubbles: true,
      cancelable: true,
      clientX: bounds.x + 2,
      clientY: bounds.y + bounds.height / 2,
    }));
  }, reorderTargetBounds);
  await page.waitForFunction(() => [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
    .find((item) => item.innerText.trim() === 'F')?.getAttribute('data-drag-preview') === 'reorder');
  await page.waitForFunction(() => [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
    .find((item) => item.innerText.trim() === 'G')?.classList.contains('hidden'));
  await page.waitForTimeout(220);
  if (await section.locator('[data-drag-placeholder]').count() !== 1) {
    throw new Error('Reorder preview did not reserve the dragged chord slot');
  }
  const placeholderBounds = await section.locator('[data-drag-placeholder]').boundingBox();
  const visibleFBounds = await section.locator('span[draggable="true"]').filter({ hasText: 'F' }).boundingBox();
  if (!placeholderBounds || !visibleFBounds || visibleFBounds.x <= placeholderBounds.x) {
    throw new Error('The chord passed by the pointer did not move into the dragged chord slot');
  }
  const laneWidthAfterPreview = (await section.locator('[data-chord-lane]').boundingBox())?.width;
  if (laneWidthBeforePreview === undefined || laneWidthAfterPreview === undefined || Math.abs(laneWidthAfterPreview - laneWidthBeforePreview) > 0.5) {
    throw new Error('The chord lane changed width during reorder preview');
  }
  const livePreviewOrder = await section.locator('[data-chord-lane]').locator('[data-lane-item]:not([data-lane-item] [data-lane-item])').evaluateAll((items) => items.filter((item) => getComputedStyle(item).display !== 'none').map((item) => item.innerText.replace(/\s+/g, ' ').trim()).join('|'));
  if (livePreviewOrder !== 'C Am|F') {
    throw new Error(`Reorder preview did not collapse the source slot: ${livePreviewOrder}`);
  }
  if ((await previewTargetLocator.getAttribute('class'))?.includes('ring-2')) {
    throw new Error('Reorder preview highlighted the destination chord instead of placing the dragged chord');
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await page.evaluate((bounds) => {
      const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
        .find((item) => item.innerText.trim() === 'F');
      if (!target) throw new Error('Preview target disappeared during stability check');
      target.dispatchEvent(new DragEvent('dragover', {
        bubbles: true,
        cancelable: true,
        clientX: bounds.x + 2,
        clientY: bounds.y + bounds.height / 2,
      }));
    }, reorderTargetBounds);
  }
  const stablePreviewOrder = await section.locator('[data-chord-lane]').locator('[data-lane-item]:not([data-lane-item] [data-lane-item])').evaluateAll((items) => items.filter((item) => getComputedStyle(item).display !== 'none').map((item) => item.innerText.replace(/\s+/g, ' ').trim()).join('|'));
  if (stablePreviewOrder !== 'C Am|F') {
    throw new Error(`Reorder preview oscillated while the pointer stayed on one side: ${stablePreviewOrder}`);
  }
  await page.evaluate(() => {
    const source = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'G');
    source?.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
  });
  await previewTransfer.dispose();
  console.log('  ✓ live preview places only the dragged chord without adjacent highlighting');

  await seedSongPage(page);
  const leftToRightTransfer = await page.evaluateHandle(() => new DataTransfer());
  const leftToRightSource = section.locator('span[draggable="true"]').filter({ hasText: 'F' });
  const leftToRightTarget = section.locator('span[draggable="true"]').filter({ hasText: 'G' });
  await leftToRightSource.dispatchEvent('dragstart', { dataTransfer: leftToRightTransfer });
  const leftToRightTargetBounds = await leftToRightTarget.boundingBox();
  if (!leftToRightTargetBounds) throw new Error('Left-to-right target has no layout bounds');
  await page.evaluate((bounds) => {
    const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'G');
    if (!target) throw new Error('Left-to-right target disappeared');
    target.dispatchEvent(new DragEvent('dragover', {
      bubbles: true,
      cancelable: true,
      clientX: bounds.x + bounds.width - 2,
      clientY: bounds.y + bounds.height / 2,
    }));
  }, leftToRightTargetBounds);
  await page.waitForFunction(() => [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
    .find((item) => item.innerText.trim() === 'G')?.getAttribute('data-drag-preview') === 'reorder');
  await page.waitForFunction(() => [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
    .find((item) => item.innerText.trim() === 'F')?.classList.contains('hidden'));
  await page.waitForTimeout(220);
  const leftToRightPlaceholder = await section.locator('[data-drag-placeholder]').boundingBox();
  const shiftedG = await section.locator('span[draggable="true"]').filter({ hasText: 'G' }).boundingBox();
  if (!leftToRightPlaceholder || !shiftedG || shiftedG.x >= leftToRightPlaceholder.x) {
    throw new Error('Left-to-right reorder did not move the passed chord into the dragged chord slot');
  }
  const leftToRightOrder = await section.locator('[data-chord-lane]').locator('[data-lane-item]:not([data-lane-item] [data-lane-item])').evaluateAll((items) => items.filter((item) => getComputedStyle(item).display !== 'none').map((item) => item.innerText.replace(/\s+/g, ' ').trim()).join('|'));
  if (leftToRightOrder !== 'C|Am|G') {
    throw new Error(`Left-to-right reorder preview produced the wrong order: ${leftToRightOrder}`);
  }
  await page.evaluate(() => {
    const source = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'F');
    source?.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
  });
  await leftToRightTransfer.dispose();
  console.log('  ✓ left-to-right preview moves the passed chord into the source slot');

  await seedSongPage(page, { left: [0, 1], right: [] });
  const leftToRightBeforeTransfer = await page.evaluateHandle(() => new DataTransfer());
  const leftToRightBeforeSource = section.locator('span[draggable="true"]').filter({ hasText: 'F' });
  const leftToRightBeforeTarget = section.locator('span[draggable="true"]').filter({ hasText: 'G' });
  await leftToRightBeforeSource.dispatchEvent('dragstart', { dataTransfer: leftToRightBeforeTransfer });
  const sourceBeforeBounds = await leftToRightBeforeSource.boundingBox();
  const targetBeforeBounds = await leftToRightBeforeTarget.boundingBox();
  if (!sourceBeforeBounds || !targetBeforeBounds) throw new Error('Left-to-right before-midpoint fixture has no layout bounds');
  await page.evaluate((bounds) => {
    const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'G');
    if (!target) throw new Error('Left-to-right before-midpoint target disappeared');
    target.dispatchEvent(new DragEvent('dragover', {
      bubbles: true,
      cancelable: true,
      clientX: bounds.x + 2,
      clientY: bounds.y + bounds.height / 2,
    }));
  }, targetBeforeBounds);
  await page.waitForFunction(() => [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
    .find((item) => item.innerText.trim() === 'G')?.getAttribute('data-drag-preview') === 'reorder');
  await page.waitForTimeout(220);
  const beforeMidpointPlaceholder = await section.locator('[data-drag-placeholder]').boundingBox();
  const beforeMidpointG = await section.locator('span[draggable="true"]').filter({ hasText: 'G' }).boundingBox();
  if (!beforeMidpointPlaceholder || !beforeMidpointG || Math.abs(beforeMidpointPlaceholder.x - sourceBeforeBounds.x) > 1 || Math.abs(beforeMidpointG.x - targetBeforeBounds.x) > 1) {
    throw new Error('Left-to-right preview moved the target before the dragged chord passed it');
  }
  await page.evaluate(() => {
    const source = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'F');
    source?.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
  });
  await leftToRightBeforeTransfer.dispose();
  console.log('  ✓ left-to-right preview stays stable before crossing the target midpoint');

  await seedSongPage(page, { left: [0, 1], right: [] });
  const oscillationTransfer = await page.evaluateHandle(() => new DataTransfer());
  const oscillationSource = section.locator('span[draggable="true"]').filter({ hasText: 'F' });
  const oscillationTarget = section.locator('span[draggable="true"]').filter({ hasText: 'G' });
  await oscillationSource.dispatchEvent('dragstart', { dataTransfer: oscillationTransfer });
  const oscillationTargetBounds = await oscillationTarget.boundingBox();
  if (!oscillationTargetBounds) throw new Error('Left-to-right oscillation target has no layout bounds');
  for (let attempt = 0; attempt < 8; attempt += 1) {
    await page.evaluate((bounds) => {
      const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
        .find((item) => item.innerText.trim() === 'G');
      target?.dispatchEvent(new DragEvent('dragover', {
        bubbles: true,
        cancelable: true,
        clientX: bounds.x + bounds.width - 2,
        clientY: bounds.y + bounds.height / 2,
      }));
    }, oscillationTargetBounds);
    await page.evaluate((bounds) => {
      const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
        .find((item) => item.innerText.trim() === 'G');
      target?.dispatchEvent(new DragEvent('dragover', {
        bubbles: true,
        cancelable: true,
        clientX: bounds.x + 2,
        clientY: bounds.y + bounds.height / 2,
      }));
    }, oscillationTargetBounds);
  }
  const competingAnimations = await oscillationTarget.evaluate((item) => item.getAnimations().length);
  if (competingAnimations > 1) {
    throw new Error(`Left-to-right preview accumulated ${competingAnimations} competing sibling animations`);
  }
  await page.evaluate(() => {
    const source = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'F');
    source?.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
  });
  await oscillationTransfer.dispose();
  console.log('  ✓ left-to-right preview replaces competing sibling animations');

  await seedSongPage(page, undefined, 'C Am F', {
    chordRowBreaks: [1],
    chordModes: ['chord', 'chord', 'chord'],
    midiSequences: [[{ pitch: 60, start: 0, duration: 400 }], [{ pitch: 69, start: 0, duration: 400 }], [{ pitch: 65, start: 0, duration: 400 }]],
  });
  const lowerRowChord = section.locator('[data-chord-index="1"]');
  const upperRowChord = section.locator('[data-chord-index="0"]');
  const upperRowBounds = await upperRowChord.boundingBox();
  if (!upperRowBounds) throw new Error('SONG-CHORD-ROW-007: upper row chord has no bounds');
  await lowerRowChord.dragTo(upperRowChord, { targetPosition: { x: 2, y: upperRowBounds.height / 2 } });
  const reorderedRowText = await section.locator('[data-chord-lane]').innerText();
  if (reorderedRowText.includes('*')) throw new Error('SONG-CHORD-ROW-007: reordering a lower-row chord converted chord shards into sequences');
  console.log('  ✓ SONG-CHORD-ROW-007: lower-row reorder preserves chord display modes');

  await seedSongPage(page, undefined, 'C Am F');
  const threeChordTransfer = await page.evaluateHandle(() => new DataTransfer());
  const threeChordSource = section.locator('span[draggable="true"]').filter({ hasText: /^C$/ });
  const threeChordMiddle = section.locator('span[draggable="true"]').filter({ hasText: /^Am$/ });
  await threeChordSource.dispatchEvent('dragstart', { dataTransfer: threeChordTransfer });
  const threeChordSourceBounds = await threeChordSource.boundingBox();
  const threeChordMiddleBounds = await threeChordMiddle.boundingBox();
  if (!threeChordSourceBounds || !threeChordMiddleBounds) throw new Error('Three-chord reorder fixture has no layout bounds');
  await page.evaluate((bounds) => {
    const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'Am');
    if (!target) throw new Error('Three-chord middle target disappeared');
    target.dispatchEvent(new DragEvent('dragover', {
      bubbles: true,
      cancelable: true,
      clientX: bounds.x + bounds.width - 2,
      clientY: bounds.y + bounds.height / 2,
    }));
  }, threeChordMiddleBounds);
  await page.waitForFunction(() => [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
    .find((item) => item.innerText.trim() === 'Am')?.getAttribute('data-drag-preview') === 'reorder');
  for (let attempt = 0; attempt < 6; attempt += 1) {
    await page.evaluate((bounds) => {
      const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
        .find((item) => item.innerText.trim() === 'Am');
      target?.dispatchEvent(new DragEvent('dragover', {
        bubbles: true,
        cancelable: true,
        clientX: bounds.x + 2,
        clientY: bounds.y + bounds.height / 2,
      }));
    }, threeChordMiddleBounds);
    await page.evaluate((bounds) => {
      const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
        .find((item) => item.innerText.trim() === 'Am');
      target?.dispatchEvent(new DragEvent('dragover', {
        bubbles: true,
        cancelable: true,
        clientX: bounds.x + bounds.width - 2,
        clientY: bounds.y + bounds.height / 2,
      }));
    }, threeChordMiddleBounds);
  }
  await page.waitForTimeout(220);
  const threeChordPlaceholder = await section.locator('[data-drag-placeholder]').boundingBox();
  const threeChordMiddleAfter = await threeChordMiddle.boundingBox();
  if (!threeChordPlaceholder || !threeChordMiddleAfter || Math.abs(threeChordMiddleAfter.x - threeChordSourceBounds.x) > 1 || threeChordPlaceholder.x <= threeChordMiddleAfter.x) {
    throw new Error(`SONG-DND-008: three-chord left-to-right reorder did not settle: ${JSON.stringify({ threeChordPlaceholder, threeChordMiddleAfter, threeChordSourceBounds })}`);
  }
  await page.evaluate(() => {
    const source = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'C');
    source?.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
  });
  await threeChordTransfer.dispose();
  console.log('  ✓ three-chord left-to-right reorder settles at the source slot');

  await seedSongPage(page, undefined, 'C Am F');
  const midpointTransfer = await page.evaluateHandle(() => new DataTransfer());
  const midpointSource = section.locator('span[draggable="true"]').filter({ hasText: /^C$/ });
  const midpointTarget = section.locator('span[draggable="true"]').filter({ hasText: /^Am$/ });
  await midpointSource.dispatchEvent('dragstart', { dataTransfer: midpointTransfer });
  const midpointSourceBounds = await midpointSource.boundingBox();
  const midpointTargetBounds = await midpointTarget.boundingBox();
  if (!midpointSourceBounds || !midpointTargetBounds) throw new Error('Midpoint reorder fixture has no layout bounds');
  await page.evaluate((bounds) => {
    const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'Am');
    if (!target) throw new Error('Midpoint reorder target disappeared');
    target.dispatchEvent(new DragEvent('dragover', {
      bubbles: true,
      cancelable: true,
      clientX: bounds.x + bounds.width / 2 + 1,
      clientY: bounds.y + bounds.height / 2,
    }));
  }, midpointTargetBounds);
  await page.waitForTimeout(100);
  const midpointPreviewKind = await midpointTarget.getAttribute('data-drag-preview');
  if (midpointPreviewKind !== 'reorder') {
    throw new Error(`Midpoint-plus-one-pixel reorder stayed in ${midpointPreviewKind ?? 'no'} preview state`);
  }
  await page.waitForTimeout(220);
  const midpointTargetAfter = await midpointTarget.boundingBox();
  if (!midpointTargetAfter || Math.abs(midpointTargetAfter.x - midpointSourceBounds.x) > 1) {
    throw new Error(`Midpoint reorder left chord 2 at ${midpointTargetAfter?.x ?? 'unknown'}, expected ${midpointSourceBounds.x}`);
  }
  await page.evaluate(() => {
    const source = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'C');
    source?.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
  });
  await midpointTransfer.dispose();
  console.log('  ✓ midpoint-plus-one-pixel reorder settles chord 2');
  }

  if (includeRegressions) {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    await seedSongPage(page, undefined, 'C Am F');
    const source = section.locator('[data-chord-index="0"]:not([data-testid])');
    const middle = section.locator('[data-chord-index="1"]');
    const sourceBounds = await source.boundingBox();
    const middleBounds = await middle.boundingBox();
    if (!sourceBounds || !middleBounds) throw new Error('SONG-DND-010: missing fixture bounds');
    if (viewport.width === 1440) await captureGifFrame(page, outputDir, 'midpoint-initial', 'Midpoint regression: C Am F before dragging');
    const transfer = await page.evaluateHandle(() => new DataTransfer());
    await source.dispatchEvent('dragstart', { dataTransfer: transfer });
    await page.waitForFunction(() => document.querySelector('[data-section-id="dnd-section"] [data-chord-index="0"]')?.getAttribute('data-dragging') === 'true');
    const point = { x: middleBounds.x + middleBounds.width / 2 + 1, y: middleBounds.y + middleBounds.height / 2 };
    for (let sample = 0; sample < 8; sample += 1) {
      await page.evaluate(({ x, y }) => {
        document.elementFromPoint(x, y).dispatchEvent(new DragEvent('dragover', {
          bubbles: true, cancelable: true, clientX: x, clientY: y,
        }));
      }, point);
      await page.waitForFunction(({ expectedX }) => {
        const item = document.querySelector('[data-section-id="dnd-section"] [data-chord-index="1"]');
        const bounds = item?.getBoundingClientRect();
        return bounds !== undefined && Math.abs(bounds.x - expectedX) <= 1;
      }, { expectedX: sourceBounds.x });
      await page.waitForTimeout(220);
      if (viewport.width === 1440 && [0, 1, 7].includes(sample)) {
        await captureGifFrame(page, outputDir, `midpoint-${sample}`, `Stationary pointer: update ${sample + 1}, Am stays in the first slot`);
      }
      const bounds = await middle.boundingBox();
      if (!bounds || Math.abs(bounds.x - sourceBounds.x) > 1) {
        throw new Error(`SONG-DND-010: stationary pointer bounced chord 2 at sample ${sample}, width ${viewport.width}: ${bounds?.x}, expected ${sourceBounds.x}`);
      }
    }
    await page.screenshot({ path: `${outputDir}/song-dnd-midpoint-${viewport.width}.png`, fullPage: true });
    await page.evaluate(({ x, y }) => {
      document.elementFromPoint(x, y).dispatchEvent(new DragEvent('drop', {
        bubbles: true, cancelable: true, clientX: x, clientY: y,
      }));
    }, point);
    await source.dispatchEvent('dragend', { dataTransfer: transfer });
    await transfer.dispose();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Drag Test', { exact: true }).waitFor();
    const order = await section.locator('[data-chord-lane] [data-lane-item]:not([data-lane-item] [data-lane-item])').allTextContents();
    if (order.map(normalize).join(' ') !== 'Am C F') throw new Error('SONG-DND-010: stable preview did not persist as Am C F');
  }
  await makeGif(
    ['initial', '0', '1', '7'].map((stage) => `${outputDir}/song-dnd-gif-midpoint-${stage}.png`),
    `${outputDir}/song-dnd-midpoint-proof.gif`,
  );
  console.log('  ✓ SONG-DND-010: stationary midpoint preview and drop persist on desktop and mobile');
  await page.setViewportSize({ width: 1440, height: 1000 });

  await seedSongPage(page, undefined, 'C Am F G');
  const fourChordTransfer = await page.evaluateHandle(() => new DataTransfer());
  const fourChordSource = section.locator('span[draggable="true"]').filter({ hasText: /^C$/ });
  const fourChordAm = section.locator('span[draggable="true"]').filter({ hasText: /^Am$/ });
  const fourChordF = section.locator('span[draggable="true"]').filter({ hasText: /^F$/ });
  const fourChordG = section.locator('span[draggable="true"]').filter({ hasText: /^G$/ });
  await fourChordSource.dispatchEvent('dragstart', { dataTransfer: fourChordTransfer });
  const fourChordSourceBounds = await fourChordSource.boundingBox();
  const fourChordAmBounds = await fourChordAm.boundingBox();
  const fourChordFBounds = await fourChordF.boundingBox();
  const fourChordGBoundsBefore = await fourChordG.boundingBox();
  if (!fourChordSourceBounds || !fourChordAmBounds || !fourChordFBounds || !fourChordGBoundsBefore) {
    throw new Error('SONG-DND-013: four-chord reorder fixture has no layout bounds');
  }
  await page.evaluate((bounds) => {
    const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'Am');
    target?.dispatchEvent(new DragEvent('dragover', {
      bubbles: true, cancelable: true, clientX: bounds.x + bounds.width - 2, clientY: bounds.y + bounds.height / 2,
    }));
  }, fourChordAmBounds);
  await page.waitForTimeout(220);
  const fourChordAmAfterPass = await fourChordAm.boundingBox();
  if (!fourChordAmAfterPass || Math.abs(fourChordAmAfterPass.x - fourChordSourceBounds.x) > 1) {
    throw new Error(`SONG-DND-013: passing chord 2 did not settle it into the source slot (x=${fourChordAmAfterPass?.x ?? 'unknown'})`);
  }
  await page.evaluate((bounds) => {
    const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'F');
    target?.dispatchEvent(new DragEvent('dragover', {
      bubbles: true, cancelable: true, clientX: bounds.x + 2, clientY: bounds.y + bounds.height / 2,
    }));
  }, fourChordFBounds);
  await page.waitForTimeout(220);
  const fourChordAmDuringNextHover = await fourChordAm.boundingBox();
  if (!fourChordAmDuringNextHover || Math.abs(fourChordAmDuringNextHover.x - fourChordSourceBounds.x) > 1) {
    throw new Error(`SONG-DND-013: chord 2 snapped back while the pointer entered chord 3's near zone (x=${fourChordAmDuringNextHover?.x ?? 'unknown'})`);
  }
  await page.evaluate((bounds) => {
    const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'F');
    target?.dispatchEvent(new DragEvent('dragover', {
      bubbles: true, cancelable: true, clientX: bounds.x + bounds.width - 2, clientY: bounds.y + bounds.height / 2,
    }));
  }, fourChordFBounds);
  await page.waitForTimeout(220);
  const fourChordAmFinal = await fourChordAm.boundingBox();
  const fourChordFFinal = await fourChordF.boundingBox();
  const fourChordGFinal = await fourChordG.boundingBox();
  if (!fourChordAmFinal || Math.abs(fourChordAmFinal.x - fourChordSourceBounds.x) > 1) {
    throw new Error(`SONG-DND-013: chord 2 did not stay settled after passing chord 3 (x=${fourChordAmFinal?.x ?? 'unknown'})`);
  }
  const passedChordShift = fourChordAmBounds.x - fourChordSourceBounds.x;
  const fourChordFExpected = fourChordFBounds.x - passedChordShift;
  if (!fourChordFFinal || Math.abs(fourChordFFinal.x - fourChordFExpected) > 1) {
    throw new Error(`SONG-DND-013: chord 3 did not slide left by chord 2's slot width (x=${fourChordFFinal?.x ?? 'unknown'}, expected ${fourChordFExpected})`);
  }
  if (!fourChordGFinal || Math.abs(fourChordGFinal.x - fourChordGBoundsBefore.x) > 1) {
    throw new Error(`SONG-DND-013: chord 4 moved even though it was not passed (x=${fourChordGFinal?.x ?? 'unknown'})`);
  }
  await page.evaluate(() => {
    const source = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'C');
    source?.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
  });
  await fourChordTransfer.dispose();
  console.log('  ✓ SONG-DND-013: passed chords stay settled while dragging across later chords in a four-chord section');

  await seedSongPage(page, undefined, 'C Am F G');
  const animTransfer = await page.evaluateHandle(() => new DataTransfer());
  const animSource = section.locator('span[draggable="true"]').filter({ hasText: /^C$/ });
  const animAm = section.locator('span[draggable="true"]').filter({ hasText: /^Am$/ });
  const animF = section.locator('span[draggable="true"]').filter({ hasText: /^F$/ });
  await animSource.dispatchEvent('dragstart', { dataTransfer: animTransfer });
  const animAmBounds = await animAm.boundingBox();
  const animFBounds = await animF.boundingBox();
  if (!animAmBounds || !animFBounds) throw new Error('SONG-DND-014: animation fixture has no layout bounds');
  await page.evaluate((bounds) => {
    const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'Am');
    target?.dispatchEvent(new DragEvent('dragover', {
      bubbles: true, cancelable: true, clientX: bounds.x + bounds.width - 2, clientY: bounds.y + bounds.height / 2,
    }));
  }, animAmBounds);
  await page.waitForTimeout(30);
  const amPlayStateAfterPass = await animAm.evaluate((element) => element.getAnimations().map((animation) => animation.playState));
  if (!amPlayStateAfterPass.includes('running')) {
    throw new Error(`SONG-DND-014: chord 2's slide-in animation did not start (playState=${JSON.stringify(amPlayStateAfterPass)})`);
  }
  await page.evaluate((bounds) => {
    const target = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'F');
    target?.dispatchEvent(new DragEvent('dragover', {
      bubbles: true, cancelable: true, clientX: bounds.x + 2, clientY: bounds.y + bounds.height / 2,
    }));
  }, animFBounds);
  const amPlayStateAfterNextHover = await animAm.evaluate((element) => element.getAnimations().map((animation) => animation.playState));
  if (!amPlayStateAfterNextHover.includes('running')) {
    throw new Error(`SONG-DND-014: chord 2's slide-in animation was cancelled by an unrelated preview update on chord 3 (playState=${JSON.stringify(amPlayStateAfterNextHover)})`);
  }
  await page.waitForTimeout(220);
  await page.evaluate(() => {
    const source = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
      .find((item) => item.innerText.trim() === 'C');
    source?.dispatchEvent(new DragEvent('dragend', { bubbles: true }));
  });
  await animTransfer.dispose();
  console.log('  ✓ SONG-DND-014: a passed chord\'s slide animation survives an unrelated later preview update');

  await seedSongPage(page, undefined, 'C Am F G Dm Em');
  const leftStableTransfer = await page.evaluateHandle(() => new DataTransfer());
  const leftStableC = section.locator('span[draggable="true"]').filter({ hasText: /^C$/ });
  const leftStableAm = section.locator('span[draggable="true"]').filter({ hasText: /^Am$/ });
  const leftStableSource = section.locator('span[draggable="true"]').filter({ hasText: /^F$/ });
  const leftStableTargets = [
    section.locator('span[draggable="true"]').filter({ hasText: /^G$/ }),
    section.locator('span[draggable="true"]').filter({ hasText: /^Dm$/ }),
    section.locator('span[draggable="true"]').filter({ hasText: /^Em$/ }),
  ];
  const leftStableInitial = await Promise.all([leftStableC.boundingBox(), leftStableAm.boundingBox()]);
  if (leftStableInitial.some((bounds) => !bounds)) throw new Error('SONG-DND-015: left-side fixture chords have no layout bounds');
  await leftStableSource.dispatchEvent('dragstart', { dataTransfer: leftStableTransfer });
  const settledPassedChords = [];
  for (const target of leftStableTargets) {
    const bounds = await target.boundingBox();
    if (!bounds) throw new Error('SONG-DND-015: later target has no layout bounds');
    await target.dispatchEvent('dragover', {
      dataTransfer: leftStableTransfer,
      clientX: bounds.x + bounds.width - 2,
      clientY: bounds.y + bounds.height / 2,
    });
    await page.waitForTimeout(30);
    const [cBounds, amBounds, cAnimations, amAnimations] = await Promise.all([
      leftStableC.boundingBox(),
      leftStableAm.boundingBox(),
      leftStableC.evaluate((element) => element.getAnimations().filter((animation) => animation.playState === 'running').length),
      leftStableAm.evaluate((element) => element.getAnimations().filter((animation) => animation.playState === 'running').length),
    ]);
    if (!cBounds || !amBounds
      || Math.abs(cBounds.x - leftStableInitial[0].x) > 1
      || Math.abs(amBounds.x - leftStableInitial[1].x) > 1
      || cAnimations || amAnimations) {
      throw new Error(`SONG-DND-015: left-side chords moved or animated while passing ${await target.innerText()}`);
    }
    for (const previous of settledPassedChords) {
      const [before, animations] = await Promise.all([
        previous.boundingBox(),
        previous.evaluate((element) => element.getAnimations().filter((animation) => animation.playState === 'running').length),
      ]);
      if (!before || animations) {
        throw new Error(`SONG-DND-015: a chord already passed jumped while passing ${await target.innerText()}`);
      }
    }
    await page.waitForTimeout(190);
    settledPassedChords.push(target);
  }
  await page.screenshot({ path: `${outputDir}/song-dnd-left-stable.png`, fullPage: true });
  await leftStableSource.dispatchEvent('dragend', { dataTransfer: leftStableTransfer });
  await leftStableTransfer.dispose();
  console.log('  ✓ SONG-DND-015: left-side chords remain still while a later chord is passed');

  await seedSongPage(page, undefined, 'C Am Dm Em F G A Bm');
  const firstChordTransfer = await page.evaluateHandle(() => new DataTransfer());
  const firstChordSource = section.locator('span[draggable="true"]').filter({ hasText: /^C$/ });
  const firstChordPassed = section.locator('span[draggable="true"]').filter({ hasText: /^Am$/ });
  const firstChordLane = section.locator('[data-chord-lane]');
  const firstChordSourceBounds = await firstChordSource.boundingBox();
  const firstChordPassedBounds = await firstChordPassed.boundingBox();
  const firstChordLaneBounds = await firstChordLane.boundingBox();
  if (!firstChordSourceBounds || !firstChordPassedBounds || !firstChordLaneBounds) {
    throw new Error('SONG-DND-016: first-chord fixture has no layout bounds');
  }
  await firstChordSource.dispatchEvent('dragstart', { dataTransfer: firstChordTransfer });
  const firstChordY = firstChordSourceBounds.y + firstChordSourceBounds.height / 2;
  const firstCrossingX = firstChordPassedBounds.x + firstChordPassedBounds.width / 2 + 2;
  for (let clientX = firstChordSourceBounds.x + firstChordSourceBounds.width / 2; clientX <= firstCrossingX; clientX += 2) {
    await page.evaluate(({ clientX, clientY }) => {
      const target = document.elementFromPoint(clientX, clientY);
      target?.dispatchEvent(new DragEvent('dragover', {
        bubbles: true, cancelable: true, clientX, clientY,
      }));
    }, { clientX, clientY: firstChordY });
  }
  await page.waitForTimeout(220);
  const firstChordSettled = await firstChordPassed.boundingBox();
  if (!firstChordSettled) throw new Error('SONG-DND-016: passed chord disappeared after first crossing');
  await page.evaluate(() => {
    window.__songDndPassedPositions = [];
    window.__songDndPassedSampler = window.setInterval(() => {
      const element = [...document.querySelectorAll('[data-section-id="dnd-section"] span[draggable="true"]')]
        .find((item) => item.innerText.trim() === 'Am');
      if (element) window.__songDndPassedPositions.push(element.getBoundingClientRect().x);
    }, 2);
  });
  for (let clientX = firstCrossingX + 2; clientX <= firstChordLaneBounds.x + firstChordLaneBounds.width - 2; clientX += 2) {
    await page.evaluate(({ clientX, clientY }) => {
      const target = document.elementFromPoint(clientX, clientY);
      target?.dispatchEvent(new DragEvent('dragover', {
        bubbles: true, cancelable: true, clientX, clientY,
      }));
    }, { clientX, clientY: firstChordY });
  }
  await page.waitForTimeout(30);
  const passedPositions = await page.evaluate(() => {
    window.clearInterval(window.__songDndPassedSampler);
    return window.__songDndPassedPositions;
  });
  const passedMinimum = Math.min(...passedPositions);
  const passedMaximum = Math.max(...passedPositions);
  if (!passedPositions.length || passedMaximum - passedMinimum > 2) {
    throw new Error(`SONG-DND-016: passed Am jumped during continuous rightward movement (range=${passedMinimum}-${passedMaximum}, settled=${firstChordSettled.x})`);
  }
  await firstChordSource.dispatchEvent('dragend', { dataTransfer: firstChordTransfer });
  await firstChordTransfer.dispose();
  console.log('  ✓ SONG-DND-016: first passed chord stays settled before the next crossing');
  }

  if (includeCore) {
  await seedSongPage(page, { left: [0, 1], right: [] });
  const movedF = section.locator('span[draggable="true"]').filter({ hasText: 'F' });
  const movedG = section.locator('span[draggable="true"]').filter({ hasText: 'G' });
  const movedGBounds = await movedG.boundingBox();
  if (!movedGBounds) throw new Error('Left-to-right drop target has no layout bounds');
  await movedF.dragTo(movedG, { targetPosition: { x: movedGBounds.width - 2, y: movedGBounds.height / 2 } });
  const leftToRightDropOrder = await section.locator('[data-chord-lane]').locator('[data-lane-item]:not([data-lane-item] [data-lane-item])').evaluateAll((items) => items.filter((item) => getComputedStyle(item).display !== 'none').map((item) => item.innerText.replace(/\s+/g, ' ').trim()).join('|'));
  if (leftToRightDropOrder !== 'C Am|G|F') {
    throw new Error(`Left-to-right drop produced the wrong order: ${leftToRightDropOrder}`);
  }
  console.log('  ✓ left-to-right drop preserves the requested order');

  const singleF = section.locator('span[draggable="true"]').filter({ hasText: 'F' });
  const singleG = section.locator('span[draggable="true"]').filter({ hasText: 'G' });
  await singleG.dragTo(singleF, { targetPosition: { x: 2, y: 10 } });
  if (normalize(await page.getByTestId('left-hand-group').innerText()) !== 'C Am') {
    throw new Error('Reordering a single chord broke existing group membership');
  }
  if (normalize(await section.innerText()).indexOf('G F') < 0) {
    throw new Error('Reordering a single chord did not preserve the requested lane order');
  }
  console.log('  ✓ single chord reordered without breaking group membership');

  const leftGroup = page.getByTestId('left-hand-group');
  await leftGroup.locator('span[draggable="true"]').nth(1).dragTo(leftGroup.locator('span[draggable="true"]').nth(0));
  if (normalize(await leftGroup.innerText()) !== 'Am C') throw new Error('Grouped chords did not reorder');
  await page.screenshot({ path: `${outputDir}/song-dnd-03-group-reordered.png`, fullPage: true });
  await captureGifFrame(page, outputDir, '03-group-reordered', '3. Drag Am before C: reorder inside group');

  const groupBeforeMove = await section.innerText();
  console.log('  ✓ group created and reordered internally');
  await leftGroup.dragTo(section.locator('span[draggable="true"]').filter({ hasText: 'G' }), { sourcePosition: { x: 4, y: 4 } });
  console.log('  ✓ group dragged around single');
  if (await section.innerText() === groupBeforeMove) throw new Error('Grouped block did not reorder around a single chord');
  await page.waitForFunction(() => {
    const songs = JSON.parse(localStorage.getItem('breezypiano-songs') || '[]');
    const savedGroups = songs.find((song) => song.id === 'dnd-song')?.sections?.find((item) => item.id === 'dnd-section')?.chordGroups;
    return savedGroups?.left?.length === 2 || savedGroups?.right?.length === 2;
  }, undefined, { timeout: 3000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Drag Test', { exact: true }).waitFor();
  await page.getByTestId('left-hand-group').waitFor({ timeout: 3000 });
  const persistedGroup = normalize(await page.getByTestId('left-hand-group').innerText());
  if (persistedGroup !== 'Am C') throw new Error(`Group order did not persist after reload: ${persistedGroup}`);
  await page.screenshot({ path: `${outputDir}/song-dnd-04-persisted.png`, fullPage: true });
  await captureGifFrame(page, outputDir, '04-persisted', '4. Reload: group/order persisted');

  const groupedChord = page.getByTestId('left-hand-group').locator('span[draggable="true"]').first();
  const remainingSingle = page.locator('[data-section-id="dnd-section"] span[draggable="true"]').filter({ hasText: 'G' });
  await groupedChord.dragTo(remainingSingle);
  if (await page.getByTestId('left-hand-group').count() !== 0) {
    throw new Error('Dragging a grouped chord to a single chord did not ungroup it');
  }
  await page.waitForFunction(() => {
    const songs = JSON.parse(localStorage.getItem('breezypiano-songs') || '[]');
    const groups = songs.find((song) => song.id === 'dnd-song')?.sections?.find((item) => item.id === 'dnd-section')?.chordGroups;
    return !groups || (groups.left?.length ?? 0) < 2 && (groups.right?.length ?? 0) < 2;
  }, undefined, { timeout: 3000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Drag Test', { exact: true }).waitFor();
  if (await page.getByTestId('left-hand-group').count() !== 0 || await page.getByTestId('right-hand-group').count() !== 0) {
    throw new Error('Ungrouping did not persist after reload');
  }
  await page.screenshot({ path: `${outputDir}/song-dnd-05-ungrouped.png`, fullPage: true });
  await captureGifFrame(page, outputDir, '05-ungrouped', '5. Drag grouped chord out: ungrouped');
  await captureResponsive(page, outputDir, 'song-dnd-ungrouped');

  await seedSongPage(page, { left: [0, 1], right: [2, 3] });
  const groupedLeft = page.getByTestId('left-hand-group');
  const groupedRight = page.getByTestId('right-hand-group');
  await groupedRight.locator('span[draggable="true"]').first().dragTo(groupedLeft.locator('span[draggable="true"]').nth(1));
  if (await page.getByTestId('right-hand-group').count() !== 0) {
    throw new Error('Moving a chord between groups left a one-chord group visible');
  }
  if (normalize(await page.getByTestId('left-hand-group').innerText()) !== 'C F') {
    throw new Error('Moving a chord between groups produced the wrong target order');
  }
  await page.screenshot({ path: `${outputDir}/song-dnd-06-between-groups.png`, fullPage: true });
  await captureGifFrame(page, outputDir, '06-between-groups', '6. Move F from right group into left group');
  console.log('  ✓ chord moved between groups');

  const mobilePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await seedSongPage(mobilePage);
  const mobileSection = mobilePage.locator('[data-section-id="dnd-section"]');
  await mobileSection.locator('span[draggable="true"]').nth(1).dragTo(mobileSection.locator('span[draggable="true"]').nth(0));
  await mobilePage.getByTestId('left-hand-group').waitFor({ timeout: 3000 });
  if (normalize(await mobilePage.getByTestId('left-hand-group').innerText()) !== 'C Am') {
    throw new Error('Mobile drag/drop did not create the expected group');
  }
  await mobilePage.screenshot({ path: `${outputDir}/song-dnd-mobile.png`, fullPage: true });
  await mobilePage.close();
  console.log('  ✓ mobile song drag/drop covered');
  await makeGif(
    ['01-initial', '02-group-created', '03-group-reordered', '04-persisted', '05-ungrouped', '06-between-groups']
      .map((stage) => `${outputDir}/song-dnd-gif-${stage}.png`),
    `${outputDir}/song-dnd-proof.gif`,
  );
  await writeReport(outputDir, [
    ['SONG-DND-015', 'Drag F rightward across G, Dm, and Em', 'C and Am remain fixed and never receive a transition'],
    ['SONG-DND-016', 'Drag C past Am toward Dm', 'Am stays in its settled slot until Dm is crossed'],
    ['SONG-DND-012', 'Hover over target chord center for less than 450 ms and then after 450 ms', 'Grouping is previewed only after resting for at least 450 ms'],
    ['SONG-DND-011', 'Drag past chord 2, reverse before and across its new midpoint, then reload', 'No early return or animation bounce; C Am F persists'],
    ['SONG-DND-010', 'Repeat hit-tested drag events past chord 2 midpoint, then drop and reload', 'Chord 2 stays first; Am C F persists on desktop and mobile'],
    ['Create group', 'Drag Am onto C', 'C Am grouped'],
    ['Reorder group', 'Drag Am before C', 'Am C grouped'],
    ['Reorder block', 'Drag group outer area onto G', 'Group moves in song order'],
    ['Persist', 'Reload song view', 'Am C group remains'],
    ['Ungroup', 'Drag grouped chord onto G', 'No grouping box remains'],
    ['Live preview', 'Move a chord across a lane target during drag', 'Only the dragged chord occupies the live insertion slot'],
    ['Move between groups', 'Drag F from right group into left group', 'Left group becomes C F Am'],
    ['Ungroup persistence', 'Reload after ungrouping', 'No group remains'],
    ['Mobile', 'Create a group at 390px viewport width', 'C Am group appears'],
  ]);
  console.log('PASS: song drag/drop group creation, internal reorder, block reorder, persistence, and ungroup');
  }
  if (shard === 'regressions') console.log('PASS: drag/drop midpoint and animation regressions');
} finally {
  await harness.close();
}

function normalize(value) {
  return value.replace(/\s+/g, ' ').trim();
}

async function seedSongPage(page, chordGroups, progression = 'C Am F G', sectionMetadata = {}) {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await closeAiCoach(page);
  await page.evaluate(({ groups, progression: seededProgression, sectionMetadata }) => {
    localStorage.setItem('breezypiano-songs', JSON.stringify([{
      id: 'dnd-song', title: 'Drag Test', artist: 'BreezyPiano',
      sections: [{ id: 'dnd-section', name: 'Verse', progression: seededProgression, repeats: 1, ...sectionMetadata, ...(groups ? { chordGroups: groups } : {}) }],
    }]));
    sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'dnd-song' }));
    sessionStorage.removeItem('breezypiano-scroll-position');
  }, { groups: chordGroups, progression, sectionMetadata });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await closeAiCoach(page);
  await page.getByText('Drag Test', { exact: true }).waitFor();
}

async function seedCanonicalSongPage(page, progression, chordRowBreaks) {
  const labels = progression.split(/\s+/).filter(Boolean);
  const notes = labels.flatMap((_, chordIndex) => [0, 1, 2].map((noteIndex) => ({
    id: `dnd-section-note-${chordIndex}-${noteIndex}`,
    sectionId: 'dnd-section',
    pitch: { midi: 60 + noteIndex * 4, written: { step: noteIndex === 0 ? 'C' : noteIndex === 1 ? 'E' : 'G', alter: 0, octave: 4 } },
    startTick: chordIndex * 3840,
    durationTicks: 3840,
    hand: 'right',
    staffId: 'staff-right-dnd-section',
    voiceId: 'voice-right-dnd-section',
  })));
  const score = {
    schemaVersion: 1,
    ticksPerQuarter: 960,
    title: 'Drag Test',
    artist: 'BreezyPiano',
    sections: [{ id: 'dnd-section', name: 'Verse', measureIds: labels.map((_, index) => `dnd-section-measure-${index + 1}`), repeatCount: 1, chordRowBreaks, chordGroups: { left: [], right: [] } }],
    measures: labels.map((_, index) => ({ id: `dnd-section-measure-${index + 1}`, sectionId: 'dnd-section', index, startTick: index * 3840, durationTicks: 3840, timeSignature: { beats: 4, beatType: 4 }, keySignature: { fifths: 0, mode: 'major' } })),
    staves: [{ id: 'staff-right-dnd-section', sectionId: 'dnd-section', clef: 'treble', voiceIds: ['voice-right-dnd-section'] }],
    voices: [{ id: 'voice-right-dnd-section', staffId: 'staff-right-dnd-section', order: 0 }],
    notes,
    rests: [],
    chordAnnotations: labels.map((label, chordIndex) => ({ id: `dnd-section-chord-${chordIndex}`, label, noteIds: [0, 1, 2].map((noteIndex) => `dnd-section-note-${chordIndex}-${noteIndex}`), startTick: chordIndex * 3840, durationTicks: 3840, provenance: 'authored' })),
    relations: [],
    tempoMap: [{ startTick: 0, bpm: 100 }],
    repeats: [],
    dynamics: [],
  };
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.evaluate((canonicalScore) => {
    localStorage.setItem('breezypiano-songs', JSON.stringify([{ id: 'dnd-song', title: 'Drag Test', artist: 'BreezyPiano', score: canonicalScore }]));
    sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'dnd-song' }));
    sessionStorage.removeItem('breezypiano-scroll-position');
  }, score);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await closeAiCoach(page);
  await page.getByText('Drag Test', { exact: true }).waitFor();
}

async function writeReport(directory, checks) {
  if (shard !== 'all' || process.env.BREEZYPIANO_E2E_PROOF !== '1') return;
  const stages = [
    ['Left-side stability', 'song-dnd-left-stable.png'],
    ['Reverse drag desktop', 'song-dnd-reverse-1440.png'],
    ['Reverse drag mobile', 'song-dnd-reverse-390.png'],
    ['Stationary midpoint desktop', 'song-dnd-midpoint-1440.png'],
    ['Stationary midpoint mobile', 'song-dnd-midpoint-390.png'],
    ['Initial', 'song-dnd-01-initial.png'],
    ['Group created', 'song-dnd-02-group-created.png'],
    ['Group reordered', 'song-dnd-03-group-reordered.png'],
    ['After reload', 'song-dnd-04-persisted.png'],
    ['Ungrouped', 'song-dnd-05-ungrouped.png'],
    ['Between groups', 'song-dnd-06-between-groups.png'],
  ];
  const images = Object.fromEntries(await Promise.all(stages.map(async ([label, filename]) => [label, `data:image/png;base64,${(await readFile(`${directory}/${filename}`)).toString('base64')}`])));
  images.Mobile = `data:image/png;base64,${(await readFile(`${directory}/song-dnd-mobile.png`)).toString('base64')}`;
  const rows = checks.map(([name, action, expected]) => `<tr><td>PASS</td><td>${name}</td><td>${action}</td><td>${expected}</td></tr>`).join('');
  const cards = [...stages.map(([label]) => label), 'Mobile'].map((label) => `<figure><img src="${images[label]}" alt="${label} stage"><figcaption>${label}</figcaption></figure>`).join('');
  const gif = `data:image/gif;base64,${(await readFile(`${directory}/song-dnd-proof.gif`)).toString('base64')}`;
  await writeFile(`${directory}/song-dnd-report.html`, `<!doctype html><meta charset="utf-8"><title>BreezyPiano drag/drop proof</title><style>body{font:16px system-ui;background:#101010;color:#eee;max-width:1400px;margin:32px auto;padding:0 24px}table{border-collapse:collapse;width:100%;margin:24px 0}td,th{border:1px solid #444;padding:10px;text-align:left}td:first-child{color:#69e6a0;font-weight:700}section{display:flex;flex-wrap:wrap;gap:18px}figure{margin:0;width:420px}img{width:100%;border:1px solid #444;border-radius:8px}figcaption{padding:8px 0;font-weight:600}.proof-gif{max-width:720px}</style><h1>BreezyPiano drag/drop proof</h1><p>Generated by <code>npm run test:e2e:song-dnd</code>. Every check below passed in a fresh seeded song fixture.</p><h2>Animated scenario overview</h2><img class="proof-gif" src="${gif}" alt="Animated drag and drop scenario overview"><table><thead><tr><th>Status</th><th>Scenario</th><th>Action</th><th>Expected result</th></tr></thead><tbody>${rows}</tbody></table><section>${cards}</section>`);
  await writeFile(`${directory}/song-dnd-report.json`, JSON.stringify({ passed: true, checks: checks.map(([name, action, expected]) => ({ name, action, expected })) }, null, 2));
}

async function captureGifFrame(page, directory, stage, label) {
  if (process.env.BREEZYPIANO_E2E_PROOF !== '1') return;
  await page.evaluate((text) => {
    const existing = document.getElementById('proof-frame-label');
    existing?.remove();
    const banner = document.createElement('div');
    banner.id = 'proof-frame-label';
    banner.textContent = text;
    Object.assign(banner.style, {
      position: 'fixed', zIndex: '99999', left: '16px', bottom: '16px',
      padding: '10px 14px', borderRadius: '8px', color: '#fff',
      background: 'rgba(0,0,0,.88)', border: '1px solid rgba(255,255,255,.3)',
      font: '600 16px system-ui', pointerEvents: 'none',
    });
    document.body.appendChild(banner);
  }, label);
  await page.screenshot({ path: `${directory}/song-dnd-gif-${stage}.png`, fullPage: true });
  await page.evaluate(() => document.getElementById('proof-frame-label')?.remove());
}

async function makeGif(paths, gifPath) {
  if (process.env.BREEZYPIANO_E2E_PROOF !== '1') return;
  const width = 1440;
  const height = 1000;
  const encoder = new GIFEncoder(width, height, 'octree', false, paths.length);
  encoder.setDelay(900);
  encoder.setRepeat(0);
  encoder.setQuality(1);
  encoder.start();
  for (const path of paths) {
    const source = PNG.sync.read(await readFile(path));
    const pixels = Buffer.alloc(width * height * 4);
    for (let y = 0; y < height; y += 1) {
      const sourceY = Math.min(source.height - 1, Math.floor(y * source.height / height));
      for (let x = 0; x < width; x += 1) {
        const sourceX = Math.min(source.width - 1, Math.floor(x * source.width / width));
        const sourceOffset = (sourceY * source.width + sourceX) * 4;
        const targetOffset = (y * width + x) * 4;
        source.data.copy(pixels, targetOffset, sourceOffset, sourceOffset + 4);
      }
    }
    encoder.addFrame({ getImageData: () => ({ data: pixels }) });
  }
  encoder.finish();
  await writeFile(gifPath, encoder.out.getData());
  const hash = createHash('sha256').update(await readFile(gifPath)).digest('hex');
  if (!hash) throw new Error('GIF hash was empty');
}

async function verifyMultilineReordering(page, section) {
  const failures = [];

  await seedCanonicalSongPage(page, 'C Am F G', [2]);
  const canonicalRows = section.locator('[data-chord-row]');
  const canonicalRowsBefore = await chordRowOrders(section);
  const secondRowInput = canonicalRows.nth(1).getByRole('textbox', { name: 'Add chord to Verse line 2' });
  await secondRowInput.fill('Dm');
  await secondRowInput.press('Enter');
  const canonicalRowsAfter = await chordRowOrders(section);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]')[0]?.score?.chordAnnotations?.length === 5, undefined, { timeout: 3000 }).catch(() => {});
  const storedCanonicalLabels = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-songs') ?? '[]')[0]?.score?.chordAnnotations?.map((annotation) => annotation.label));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByText('Drag Test', { exact: true }).waitFor();
  const canonicalReloadRows = await chordRowOrders(section);
  if (canonicalReloadRows.join('|') !== 'C Am|F G Dm') failures.push(`SONG-DND-023: canonical rows ${canonicalRowsBefore.join('|')} -> ${canonicalRowsAfter.join('|')} -> ${canonicalReloadRows.join('|')}; stored=${storedCanonicalLabels?.join(' ')}`);
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/song-dnd-canonical-persisted.png`, fullPage: true });

  await seedSongPage(page, undefined, 'C Am F G Dm Em', { chordRowBreaks: [3, 5] });
  const stableRows = section.locator('[data-chord-row]');
  const stableSource = stableRows.nth(0).locator('[data-lane-item]').nth(0);
  const stableTarget = stableRows.nth(0).locator('[data-lane-item]').nth(2);
  const stableTargetBounds = await stableTarget.boundingBox();
  if (!stableTargetBounds) throw new Error('SONG-DND-024: same-row target has no layout bounds');
  const stableTransfer = await page.evaluateHandle(() => new DataTransfer());
  const lowerRowsBefore = await chordRowBounds(stableRows);
  await stableSource.dispatchEvent('dragstart', { dataTransfer: stableTransfer });
  for (let sample = 0; sample < 3; sample += 1) {
    await stableTarget.dispatchEvent('dragover', {
      dataTransfer: stableTransfer,
      clientX: stableTargetBounds.x + stableTargetBounds.width - 1,
      clientY: stableTargetBounds.y + stableTargetBounds.height / 2,
    });
    await page.waitForTimeout(75);
  }
  const lowerRowsDuring = await chordRowBounds(stableRows);
  const stablePlaceholderRow = await section.locator('[data-drag-placeholder]').evaluate((placeholder) =>
    [...placeholder.closest('[data-chord-lane]').querySelectorAll('[data-chord-row]')].indexOf(placeholder.closest('[data-chord-row]')),
  ).catch(() => -1);
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/song-dnd-same-row-preview.png`, fullPage: true });
  await stableTarget.dispatchEvent('drop', {
    dataTransfer: stableTransfer,
    clientX: stableTargetBounds.x + stableTargetBounds.width - 1,
    clientY: stableTargetBounds.y + stableTargetBounds.height / 2,
  });
  await stableTransfer.dispose();
  const stableDropRows = await chordRowOrders(section);
  if (stablePlaceholderRow !== 0 || lowerRowsBefore.slice(1).join('|') !== lowerRowsDuring.slice(1).join('|') || stableDropRows.join('|') !== 'Am F C|G Dm|Em') {
    failures.push(`SONG-DND-024: preview row=${stablePlaceholderRow}, bounds=${lowerRowsBefore.join('|')} -> ${lowerRowsDuring.join('|')}, drop=${stableDropRows.join('|')}`);
  }
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/song-dnd-first-to-row-end.png`, fullPage: true });

  await seedSongPage(page, undefined, 'C Am F G', { chordRowBreaks: [2] });
  const boundaryRows = section.locator('[data-chord-row]');
  const boundarySource = boundaryRows.nth(0).locator('[data-lane-item]').nth(1);
  const boundaryTarget = boundaryRows.nth(1).locator('[data-lane-item]').nth(0);
  const boundaryTargetBounds = await boundaryTarget.boundingBox();
  if (!boundaryTargetBounds) throw new Error('SONG-DND-025: next-row target has no layout bounds');
  await boundarySource.dragTo(boundaryTarget, { targetPosition: { x: 1, y: boundaryTargetBounds.height / 2 } });
  const boundaryDropRows = await chordRowOrders(section);
  if (boundaryDropRows.join('|') !== 'C|Am F G') failures.push(`SONG-DND-025: boundary drop produced ${boundaryDropRows.join('|')}`);
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/song-dnd-boundary-cross-row.png`, fullPage: true });

  await seedSongPage(page, { left: [], right: [] }, 'C Am F G Dm Em', { chordRowBreaks: [2, 4] });
  const beforeRows = section.locator('[data-chord-row]');
  const beforeSource = beforeRows.nth(0).locator('[data-lane-item]').nth(0);
  const beforeTarget = beforeRows.nth(2).locator('[data-lane-item]').nth(0);
  const beforeTargetBounds = await beforeTarget.boundingBox();
  if (!beforeTargetBounds) throw new Error('SONG-DND-026: lower-row before target has no layout bounds');
  await beforeSource.dragTo(beforeTarget, { targetPosition: { x: 1, y: beforeTargetBounds.height / 2 } });
  const beforeDropRows = await chordRowOrders(section);
  if (beforeDropRows.join('|') !== 'Am|F G|C Dm Em') failures.push(`SONG-DND-026: before drop produced ${beforeDropRows.join('|')}`);
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/song-dnd-before-lower-row.png`, fullPage: true });

  await seedSongPage(page, { left: [], right: [4, 5] }, 'C Am F G Dm Em', { chordRowBreaks: [2, 4] });
  const groupedRows = section.locator('[data-chord-row]');
  const groupedSource = groupedRows.nth(0).locator('[data-lane-item]').nth(0);
  const groupedTarget = groupedRows.nth(2).getByTestId('right-hand-group').locator('[data-lane-item]').nth(0);
  const groupedTargetBounds = await groupedTarget.boundingBox();
  if (!groupedTargetBounds) throw new Error('SONG-DND-027: grouped lower-row target has no layout bounds');
  await groupedSource.dragTo(groupedTarget, { targetPosition: { x: 1, y: groupedTargetBounds.height / 2 } });
  const groupedDropRows = await chordRowOrders(section);
  const groupedChordText = await section.getByTestId('right-hand-group').innerText();
  if (groupedDropRows.join('|') !== 'Am|F G|C Dm Em' || normalize(groupedChordText) !== 'Dm Em') {
    failures.push(`SONG-DND-027: grouped drop produced rows=${groupedDropRows.join('|')}, group=${groupedChordText}`);
  }
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/song-dnd-grouped-cross-row.png`, fullPage: true });

  await seedSongPage(page, undefined, 'C Am F G', { chordRowBreaks: [2] });
  const firstRow = section.locator('[data-chord-row]').nth(0);
  const firstRowInput = firstRow.getByRole('textbox', { name: 'Add chord to Verse line 1' });
  await firstRow.locator('[data-lane-item]').nth(0).dragTo(firstRowInput);
  const inputDropRows = await chordRowOrders(section);
  const inputDropValue = await firstRowInput.inputValue();
  const inputFocused = await firstRowInput.evaluate((input) => input === document.activeElement);
  if (inputDropRows.join('|') !== 'Am C|F G' || inputDropValue || inputFocused) {
    failures.push(`SONG-DND-020: input drop produced rows=${inputDropRows.join('|')}, value=${inputDropValue}, focused=${inputFocused}`);
  }
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/song-dnd-row-end-drop.png`, fullPage: true });

  await seedSongPage(page, undefined, 'C Am F G Dm Em', { chordRowBreaks: [2, 4] });
  const rows = section.locator('[data-chord-row]');
  const source = rows.nth(0).locator('[data-lane-item]').nth(0);
  const sourceTransfer = await page.evaluateHandle(() => new DataTransfer());
  const otherRowsBefore = await chordRowBounds(rows);
  await source.dispatchEvent('dragstart', { dataTransfer: sourceTransfer });
  const topInput = rows.nth(0).getByRole('textbox', { name: 'Add chord to Verse line 1' });
  const topInputBounds = await topInput.boundingBox();
  if (!topInputBounds) throw new Error('SONG-DND-021: top-row input has no layout bounds');
  await topInput.dispatchEvent('dragover', {
    dataTransfer: sourceTransfer,
    clientX: topInputBounds.x + topInputBounds.width / 2,
    clientY: topInputBounds.y + topInputBounds.height / 2,
  });
  await page.waitForTimeout(75);
  const otherRowsDuring = await chordRowBounds(rows);
  const placeholderRow = await section.locator('[data-drag-placeholder]').evaluate((placeholder) =>
    [...placeholder.closest('[data-chord-lane]').querySelectorAll('[data-chord-row]')].indexOf(placeholder.closest('[data-chord-row]')),
  ).catch(() => -1);
  if (placeholderRow !== 0 || otherRowsBefore.slice(1).join('|') !== otherRowsDuring.slice(1).join('|')) {
    failures.push(`SONG-DND-021: top-row drag moved other rows or targeted row ${placeholderRow}: ${otherRowsBefore.join('|')} -> ${otherRowsDuring.join('|')}`);
  }
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/song-dnd-multiline-preview.png`, fullPage: true });
  await source.dispatchEvent('dragend', { dataTransfer: sourceTransfer });
  await sourceTransfer.dispose();

  await seedSongPage(page, undefined, 'C Am F G Dm Em', { chordRowBreaks: [2, 4] });
  const bottomRow = section.locator('[data-chord-row]').nth(2);
  const reverseSource = bottomRow.locator('[data-lane-item]').nth(1);
  const reverseTarget = bottomRow.locator('[data-lane-item]').nth(0);
  const reverseTargetBounds = await reverseTarget.boundingBox();
  if (!reverseTargetBounds) throw new Error('SONG-DND-022: lower-row target has no layout bounds');
  const reverseTransfer = await page.evaluateHandle(() => new DataTransfer());
  await reverseSource.dispatchEvent('dragstart', { dataTransfer: reverseTransfer });
  const bottomRowLane = bottomRow.locator(':scope > div').nth(1);
  await bottomRowLane.dispatchEvent('dragover', {
    dataTransfer: reverseTransfer,
    clientX: reverseTargetBounds.x + 1,
    clientY: reverseTargetBounds.y + reverseTargetBounds.height / 2,
  });
  await page.waitForTimeout(75);
  await bottomRowLane.dispatchEvent('drop', {
    dataTransfer: reverseTransfer,
    clientX: reverseTargetBounds.x + 1,
    clientY: reverseTargetBounds.y + reverseTargetBounds.height / 2,
  });
  await reverseTransfer.dispose();
  const reverseRows = await chordRowOrders(section);
  if (reverseRows.join('|') !== 'C Am|F G|Em Dm') failures.push(`SONG-DND-022: right-to-left drop produced ${reverseRows.join('|')}`);
  if (process.env.BREEZYPIANO_E2E_PROOF === '1') await page.screenshot({ path: `${outputDir}/song-dnd-right-to-left-row.png`, fullPage: true });

  if (failures.length) throw new Error(failures.join('\n'));
  console.log('  ✓ SONG-DND-020 through SONG-DND-027: multiline persistence and row targets remain correct');
}

function chordRowOrders(section) {
  return section.locator('[data-chord-row]').evaluateAll((rows) => rows.map((row) =>
    [...row.querySelectorAll(':scope > div [data-lane-item]:not([data-lane-item] [data-lane-item])')]
      .map((item) => [...item.querySelectorAll('button')].map((button) => button.textContent?.trim()).filter(Boolean).join(' '))
      .filter(Boolean)
      .join(' '),
  ));
}

function chordRowBounds(rows) {
  return rows.evaluateAll((elements) => elements.map((row) =>
    [...row.querySelectorAll(':scope > div [data-lane-item]')]
      .map((item) => {
        const bounds = item.getBoundingClientRect();
        return `${item.getAttribute('data-chord-index')}:${Math.round(bounds.x)},${Math.round(bounds.y)}`;
      })
      .join(';'),
  ));
}

async function verifyReverseDrag(page, section) {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 1000 });
    await seedSongPage(page, undefined, 'C Am F');
    const source = section.locator('[data-chord-index="0"]:not([data-testid])');
    const middle = section.locator('[data-chord-index="1"]');
    const first = await source.boundingBox();
    const original = await middle.boundingBox();
    if (!first || !original) throw new Error('SONG-DND-011: missing fixture bounds');
    const transfer = await page.evaluateHandle(() => new DataTransfer());
    await source.dispatchEvent('dragstart', { dataTransfer: transfer });
    const y = original.y + original.height / 2;
    const originalMidpoint = original.x + original.width / 2;
    const shiftedMidpoint = first.x + original.width / 2;
    const stages = [
      ['forward', originalMidpoint + 1, first.x],
      ['old-midpoint', originalMidpoint - 1, first.x],
      ['new-midpoint-before', shiftedMidpoint + 1, first.x],
      ['returned', shiftedMidpoint - 1, original.x],
      ['returned-hold', shiftedMidpoint - 1, original.x],
      ['forward-again', originalMidpoint + 1, first.x],
      ['return-again', shiftedMidpoint - 1, original.x],
    ];
    for (const [stage, x, expected] of stages) {
      await page.evaluate(({ x, y }) => {
        document.elementFromPoint(x, y).dispatchEvent(new DragEvent('dragover', {
          bubbles: true, cancelable: true, clientX: x, clientY: y,
        }));
      }, { x, y });
      await page.waitForTimeout(220);
      const bounds = await middle.boundingBox();
      if (!bounds || Math.abs(bounds.x - expected) > 1) {
        throw new Error(`SONG-DND-011: ${stage} at width ${width}: chord 2 at ${bounds?.x}, expected ${expected}`);
      }
      if (width === 1440) await captureGifFrame(page, outputDir, `reverse-${stage}`, `Reverse drag: ${stage}`);
    }
    for (const x of [originalMidpoint + 1, originalMidpoint - 1]) {
      await page.evaluate(({ x, y }) => {
        document.elementFromPoint(x, y).dispatchEvent(new DragEvent('dragover', {
          bubbles: true, cancelable: true, clientX: x, clientY: y,
        }));
      }, { x, y });
      await page.waitForTimeout(20);
    }
    await page.waitForTimeout(220);
    const duringAnimation = await middle.boundingBox();
    if (!duringAnimation || Math.abs(duringAnimation.x - first.x) > 1) {
      throw new Error('SONG-DND-011: reversal during animation used the old midpoint');
    }
    await page.evaluate(({ x, y }) => {
      document.elementFromPoint(x, y).dispatchEvent(new DragEvent('dragover', {
        bubbles: true, cancelable: true, clientX: x, clientY: y,
      }));
    }, { x: shiftedMidpoint - 1, y });
    await page.waitForTimeout(220);
    await page.screenshot({ path: `${outputDir}/song-dnd-reverse-${width}.png`, fullPage: true });
    await page.evaluate(({ x, y }) => {
      document.elementFromPoint(x, y).dispatchEvent(new DragEvent('drop', {
        bubbles: true, cancelable: true, clientX: x, clientY: y,
      }));
    }, { x: shiftedMidpoint - 1, y });
    await source.dispatchEvent('dragend', { dataTransfer: transfer });
    await transfer.dispose();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('Drag Test', { exact: true }).waitFor();
    const order = await section.locator('[data-chord-lane] [data-lane-item]:not([data-lane-item] [data-lane-item])').allTextContents();
    if (order.map(normalize).join(' ') !== 'C Am F') throw new Error('SONG-DND-011: return order did not persist');
    const groupingTransfer = await page.evaluateHandle(() => new DataTransfer());
    await source.dispatchEvent('dragstart', { dataTransfer: groupingTransfer });
    await page.evaluate(({ x, y }) => {
      document.elementFromPoint(x, y).dispatchEvent(new DragEvent('dragover', {
        bubbles: true, cancelable: true, clientX: x, clientY: y,
      }));
    }, { x: originalMidpoint + 1, y });
    await page.waitForTimeout(220);
    const third = section.locator('[data-chord-index="2"]');
    const thirdBounds = await third.boundingBox();
    await third.dispatchEvent('dragover', {
      dataTransfer: groupingTransfer, clientX: thirdBounds.x + thirdBounds.width / 2, clientY: y,
    });
    await page.waitForFunction(() => document.querySelector('[data-chord-index="2"]')?.getAttribute('data-drag-preview') === 'group');
    await third.dispatchEvent('drop', { dataTransfer: groupingTransfer });
    await source.dispatchEvent('dragend', { dataTransfer: groupingTransfer });
    await groupingTransfer.dispose();
    if (normalize(await section.getByTestId('left-hand-group').innerText()) !== 'C F') {
      throw new Error('SONG-DND-011: reordering disabled grouping on an unmoved chord');
    }

  }
  await makeGif(
    ['forward', 'old-midpoint', 'new-midpoint-before', 'returned', 'returned-hold', 'forward-again', 'return-again']
      .map((stage) => `${outputDir}/song-dnd-gif-reverse-${stage}.png`),
    `${outputDir}/song-dnd-reverse-proof.gif`,
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
}
