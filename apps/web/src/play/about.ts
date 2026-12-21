/**
 * What each activity is good for, in a sentence a parent would say.
 *
 * Shown under the game on its public preview page, which is also that game's
 * page in search results -- so it is written for the parent deciding whether
 * this is worth their child's time, not for the child already playing.
 */
export const BUILDS: Record<string, string> = {
  paint: 'Free drawing with stamps and colours — imagination, and fine control of a pointer.',
  typing: 'Finding keys without looking: the first steps of touch typing, at the child’s own pace.',
  blocks: 'Sequencing and loops — the idea underneath all programming — by guiding a robot home.',
  numbers: 'Quick mental arithmetic, with problems that get harder only as answers get faster.',
  memory: 'Visual memory and concentration, one pair of cards at a time.',
  spell: 'Spelling and letter order, by rebuilding words from their scrambled letters.',
  piano: 'Rhythm, pitch and the Indian sargam (Sa Re Ga Ma), with songs to play along to.',
  snake: 'Planning ahead and quick reactions: every apple makes the next turn harder.',
  tictactoe: 'Thinking one move ahead — against a robot that plays properly, or a sibling.',
  fourrow: 'Strategy and blocking: spotting the four your opponent is building before it is built.',
  echo: 'Working memory: a sequence of colours that grows by one each round.',
  maze: 'Spatial reasoning and route planning, with a new maze every time.',
  slide: 'Logical problem solving: the classic sliding-number puzzle, always solvable.',
  bricks: 'Hand–eye coordination and angles — where the ball goes depends on where it lands.',
  writer: 'Writing stories and homework, with a word count and nothing uploaded.',
  tables: 'Times tables learned one at a time, until each one is known cold.',
  india: 'Indian geography: states, capitals and places worth seeing.',
  merge: 'Planning and number sense: doubling tiles all the way to 2048.',
  code: 'Real HTML, CSS and JavaScript, with a live preview beside the code.',
};

// Plain catalogue examples. Also used by the build for share previews.
export const samples: Record<string, [task: string, related: string]> = {
  paint: ['Draw a garden with three flowers.', 'writer'],
  typing: ['Type each word without a slip.', 'spell'],
  blocks: ['Guide the robot to the goal.', 'code'],
  numbers: ['What is 7 + 5?', 'tables'],
  memory: ['Find two matching cards.', 'echo'],
  spell: ['Put C, T and A in order to spell cat.', 'typing'],
  piano: ['Play Sa, Re, Ga and back.', 'echo'],
  snake: ['Collect three apples.', 'maze'],
  tictactoe: ['Make a diagonal line of three.', 'fourrow'],
  fourrow: ['Connect four counters in a row.', 'tictactoe'],
  echo: ['Repeat a four-colour sequence.', 'memory'],
  maze: ['Find a route to the exit.', 'blocks'],
  slide: ['Move the numbers into order.', 'merge'],
  bricks: ['Bounce the ball into a corner.', 'snake'],
  writer: ['Write a story about a flying bicycle.', 'paint'],
  tables: ['How much is 6 × 7?', 'numbers'],
  india: ['What is the capital of Kerala?', 'memory'],
  merge: ['Combine two eights to make 16.', 'slide'],
  code: ['Change the heading and press Run.', 'blocks'],
};
