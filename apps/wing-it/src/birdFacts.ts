/**
 * A few facts about the real bird behind each one in the game, in the order the birds are drawn
 * (render/birds.ts). Written from general field-guide knowledge; sizes are typical body lengths.
 */
export interface BirdFact {
  /** The bird's full common name. */
  name: string
  /** Its scientific name. */
  latin: string
  size: string
  eats: string
  lives: string
  /** One thing worth remembering. */
  know: string
}

export const BIRD_FACTS: BirdFact[] = [
  {
    name: 'Rhinoceros hornbill',
    latin: 'Buceros rhinoceros',
    size: 'About 80 to 90 cm, one of the biggest hornbills',
    eats: 'Mostly fruit, figs above all, with insects and small animals',
    lives: 'Tall rainforest in the Malay Peninsula, Sumatra, Java and Borneo',
    know: 'The mother seals herself inside a tree hollow to nest, leaving a slit through which the father feeds her and the chick. It is the national bird of Malaysia.',
  },
  {
    name: 'Blue-eared kingfisher',
    latin: 'Alcedo meninting',
    size: 'About 16 cm, roughly the size of a sparrow',
    eats: 'Small fish, shrimps and water insects',
    lives: 'Shady forest streams and mangroves across South and Southeast Asia',
    know: 'It watches from a low perch over the water, then dives in headfirst and is back on its perch within a second or two.',
  },
  {
    name: 'Blue-tailed bee-eater',
    latin: 'Merops philippinus',
    size: 'About 23 to 26 cm, plus its two long tail streamers',
    eats: 'Bees, wasps and dragonflies, caught in the air',
    lives: 'Open country near water in South and Southeast Asia; many migrate with the seasons',
    know: 'Before swallowing a bee it beats and rubs it on a branch to get rid of the sting. It nests in tunnels it digs in sandy banks.',
  },
  {
    name: 'Black-naped oriole',
    latin: 'Oriolus chinensis',
    size: 'About 25 to 27 cm',
    eats: 'Fruit, berries and insects',
    lives: 'Gardens, parks and woodland across East and Southeast Asia, often in towns',
    know: 'You usually hear it before you see it: a loud, fluting whistle from high in a tree. The black band through its eyes meets at the back of its neck.',
  },
  {
    name: 'Crimson sunbird',
    latin: 'Aethopyga siparaja',
    size: 'About 11 cm, and only a few grams',
    eats: 'Nectar, and small insects for its chicks',
    lives: 'Forest edges and gardens from India to Indonesia',
    know: 'Its long curved bill and tube-shaped tongue reach deep into flowers. It can hover for a moment like a hummingbird, but mostly perches to feed. Only the male is crimson.',
  },
  {
    name: 'Green broadbill',
    latin: 'Calyptomena viridis',
    size: 'About 17 to 20 cm, round and short-tailed',
    eats: 'Soft fruit, mostly figs',
    lives: 'Lowland rainforest in the Malay Peninsula, Sumatra and Borneo',
    know: 'It is so leaf-green that it vanishes in the canopy, and a tuft of feathers almost hides its wide bill. It is losing its forest and is listed as Near Threatened.',
  },
  {
    name: 'Buffy fish owl',
    latin: 'Ketupa ketupu',
    size: 'About 40 to 48 cm',
    eats: 'Fish, frogs, crabs and other small animals',
    lives: 'Near streams, mangroves and fish ponds across Southeast Asia',
    know: 'Its legs are bare of feathers, which suits a hunter that snatches prey from the water. The tufts on its head stick out sideways and are only feathers: its real ears are hidden lower down.',
  },
  {
    name: 'Asian fairy-bluebird',
    latin: 'Irena puella',
    size: 'About 24 to 27 cm',
    eats: 'Fruit, figs above all, and some nectar',
    lives: 'The canopy of evergreen forest from India to Southeast Asia',
    know: 'The male is glossy blue and black with red eyes; the female is a duller blue-green all over. They often gather with other birds in a fruiting fig tree.',
  },
]
