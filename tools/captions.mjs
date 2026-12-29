import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { digest } from './catalog.mjs'
import { startVision } from './vision.mjs'

// Also used when the vision runtime is unavailable. A title is a stronger signal
// than the labels of its components (a building can contain chairs and lamps).
const subjects = {
  Architecture:
    /\b(house|building|cabin|temple|shop|ramen counter|restaurant|cafe|cathedral|nave|basilica|church|tower|bridge|castle|skyscraper|storefront|pagoda|windmill|barn|roof|facade)\b/i,
  Aviation:
    /\b(airplane|aeroplane|aircraft|plane|jet|helicopter|airliner|biplane|drone|fuselage|cockpit)\b/i,
  Lighting: /\b(lamp|light|chandelier|lantern|sconce|lampshade|pendant light)\b/i,
  Furniture:
    /\b(chair|armchair|table|sofa|desk|bench|stool|couch|shelf|bed|cabinet|bookshelf|dresser|wardrobe)\b/i,
  Electronics:
    /\b(camera|television|tv|computer|terminal|monitor|speaker|keyboard|laptop|phone|console|radio|headphones|smartphone|gamepad|handheld)\b/i,
  Vehicles:
    /\b(car|truck|vehicle|bus|train|boat|yacht|ship|bicycle|bike|motorcycle|scooter|van|taxi|wheel|sedan|supercar|submarine)\b/i,
  Nature:
    /\b(tree|forest|plant|flower|cactus|palm|rock|boulder|mushroom|bamboo|grass|fern|mountain|leaf)\b/i,
  Animals:
    /\b(cat|dog|horse|fish|whale|animal|lion|tiger|turtle|shark|bear|bird|eagle|rabbit|dinosaur|penguin|fox)\b/i,
  Characters:
    /\b(character|human|person|robot|android|knight|wizard|dragon|warrior|creature|mech|avatar|humanoid)\b/i,
  'Food & Drink':
    /\b(food|fruit|burger|pizza|sushi|bread|cake|ramen|coffee|drink|donut|sandwich|apple|dessert)\b/i,
  Interiors: /\b(bedroom|bathroom|living room|kitchen|interior|office|lobby)\b/i,
  Environments: /\b(landscape|city|village|island|diorama|street|environment|park)\b/i,
  Clothing: /\b(jacket|shirt|coat|dress|pants|shoes?|sneakers?|boots?|hat|cap|clothing)\b/i,
  Accessories: /\b(bag|watch|backpack|necklace|ring|bracelet|sunglasses|helmet)\b/i,
  Tools: /\b(hammer|drill|screwdriver|saw|wrench|tool|axe|scissors)\b/i,
  'Sci-Fi': /\b(spaceship|starship|spacecraft|satellite|sci fi|ray gun)\b/i,
  Instruments: /\b(guitar|violin|piano|saxophone|flute|drums?)\b/i,
  Props: /\b(bottle|vase|crate|cup|mug|bowl|sculpture|statue|chest|book|toy|clock|box)\b/i,
}
const categories = Object.keys(subjects)
const list = new Intl.ListFormat('en')
const clean = (value) =>
  typeof value === 'string'
    ? value
        .replace(/[^\p{L}\p{N} '’-]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 70)
    : ''
function labels(items) {
  const names = new Set()
  for (const item of items || []) {
    const name = clean(item.name)
      .replace(/[-\d ]+$/, '')
      .trim()
    if (
      name.length > 2 &&
      !/^(mesh|material|scene|group|object|default|node|auxscene|untitled|geometry)$/i.test(name)
    )
      names.add(name)
    if (names.size === 80) break
  }
  return [...names]
}
function categoryOf(text) {
  return categories.find((c) => subjects[c].test(text.replace(/-/g, ' ')))
}
function features(parts) {
  // Mention recognizable parts only, never raw internal labels or arbitrary instructions.
  const terms =
    /\b(fuselage|engine|windshield|wingtip|cockpit|propeller|roof|plinth|lantern|counter|stool|balcony|nave|tower|arch|spire|door|window|chimney|steering wheel|handlebar|saddle|headlight|mirror|keyboard|mouse|screen|viewfinder|flash|shutter|lens|power cord|switch|shade|seat|armrest|backrest|cushion|drawer|handle|lid|strap|pendant|helmet|visor|trunk|branch|tail|beak|shell|dial|pedestal|wheel|nozzle|button|antenna|speaker)\b/gi
  return [...new Set(parts.join(' / ').toLowerCase().match(terms))].slice(0, 10)
}
function fallback(row, hints) {
  const category = categoryOf(hints.title) || hints.parts.map(categoryOf).find(Boolean) || 'Props'
  const elements = hints.features.filter((p) => !hints.title.toLowerCase().includes(p)).slice(0, 3)
  const features = elements.length
    ? ' It includes ' + list.format(elements.map((e) => (/^[aeiou]/.test(e) ? 'an ' : 'a ') + e)) + '.'
    : ''
  const [w, h, d] = row.dimensions.map((mm) =>
    mm >= 1000 ? Number((mm / 1000).toFixed(2)) + ' m' : Number((mm / 10).toFixed(2)) + ' cm',
  )
  return {
    category,
    description: row.name + ' measures ' + w + ' wide, ' + h + ' tall and ' + d + ' deep.' + features,
  }
}

function validate(suggestion, hints) {
  const { category, description } = suggestion ?? {}
  if (!categories.includes(category) || typeof description !== 'string') return
  const text = description
    .trim()
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((sentence) =>
      sentence.replace(
        /,?\s+(?:all )?(?:set |shown |placed |displayed )?(?:against|on|in front of) (?:a |an |the )?[^.,]{0,50}\b(?:background|backdrop)\.$/i,
        '.',
      ),
    )
    .filter(
      (sentence) =>
        !/\b(background|backdrop|rendering|3d model|the image|the preview)\b/i.test(sentence),
    )
    .slice(0, 2)
    .join(' ')
  if (
    text.length < 40 ||
    text.length > 325 ||
    !/[.!?]$/.test(text) ||
    /[<>{}\[\]`*#|\p{Cc}\p{Cf}]|https?:|www\.|ignore previous|system prompt|as an ai|\b(?:image|rendering) (?:shows|depicts)/iu.test(
      text,
    )
  )
    return
  // Reject unrelated subjects even if the model returned a valid category.
  const expected = categoryOf(hints.title)
  const subject = categoryOf(text.split(/[.,]/)[0])
  if (
    expected &&
    subject &&
    expected !== subject &&
    !subjects[expected].test(text) &&
    !hints.features.some((part) => text.toLowerCase().includes(part))
  )
    return
  return { category, description: text }
}

export function createCaptioner({ cache, enabled, start = startVision }) {
  let runtime
  return {
    async apply(row, json, hash, preview) {
      const missingCategory = !row.category || row.category === 'Other'
      if (!missingCategory && row.description) return 'provided'
      const hints = {
        title: clean(row.name),
        parts: labels(json.nodes),
      }
      hints.features = features(hints.parts)
      const key = digest(JSON.stringify(['vision-v3', hash, hints.title]))
      const path = join(cache, key + '.caption.json')
      let result,
        source = 'cached'
      try {
        result = validate(JSON.parse(await readFile(path, 'utf8')), hints)
      } catch (error) {
        if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error
      }
      if (!result && enabled) {
        try {
          runtime ??= start(categories)
          const model = await runtime
          result = validate(await model.suggest(preview, hints), hints)
          if (!result) throw Error('Rejected unusable gallery text')
          source = 'vision'
          await writeFile(path, JSON.stringify(result))
        } catch (error) {
          console.warn(
            'Caption generation failed for ' +
              row.id +
              ': ' +
              String(error.message)
                .replace(/[\r\n]+/g, ' ')
                .slice(0, 600),
          )
        }
      }
      if (!result) {
        source = 'fallback'
        result = fallback(row, hints)
      }
      if (missingCategory) row.category = result.category
      row.description ||= result.description
      return source
    },
    async close() {
      const model = await runtime?.catch(() => null)
      await model?.close()
    },
  }
}
