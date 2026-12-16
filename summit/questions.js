// Level Check question bank: 25 questions per level (400 total).
// Each attempt draws 5 per level, unseen ones first (see drawSet in app.js); passing a level = 4 of 5 correct.
// Math and science: later batches are added to the level's `qs` pool at the bottom of this file.
// Reading: each level has a main passage plus `more: [{ passage, qs }]`; a whole passage set is drawn at a time.
// In `c` (choices) the FIRST choice is always the correct answer. The app shuffles them on screen.
// `num` = the grade level the questions check (9 = Algebra I / high school, etc.).
window.SUMMIT_LEVELS = {
  math: {
    name: 'Math', emoji: '🔢', minutes: '10–20',
    intro: 'No calculator. Scratch paper is fine. Pick "I don\'t know" instead of guessing, so your level comes out right.',
    levels: [
      { id: 'G5', name: 'Grade 5', num: 5, qs: [
        { q: '3/4 + 1/6 = ?', c: ['11/12', '4/10', '4/12', '1'] },
        { q: '2.5 × 0.4 = ?', c: ['1', '10', '0.1', '1.25'] },
        { q: 'A box is 4 cm long, 3 cm wide, and 5 cm tall. What is its volume?', c: ['60 cm³', '12 cm³', '47 cm³', '120 cm³'] },
        { q: '1/2 ÷ 4 = ?', c: ['1/8', '2', '8', '1/2'] },
        { q: '3 + 4 × (6 − 2) = ?', c: ['19', '28', '22', '16'] },
      ]},
      { id: 'G6', name: 'Grade 6', num: 6, qs: [
        { q: 'A 12-ounce bag of granola costs $3.00. What is the price per ounce?', c: ['$0.25', '$4.00', '$0.36', '$0.30'] },
        { q: 'Solve: x ÷ 4 = 7', c: ['x = 28', 'x = 1.75', 'x = 11', 'x = 3'] },
        { q: '2/3 ÷ 4/9 = ?', c: ['3/2', '8/27', '2/3', '8/3'] },
        { q: 'A triangle has a base of 10 m and a height of 6 m. What is its area?', c: ['30 m²', '60 m²', '16 m²', '32 m²'] },
        { q: 'What is the mean (average) of 4, 8, 6, 10, and 7?', c: ['7', '6', '8', '35'] },
      ]},
      { id: 'G7', name: 'Grade 7', num: 7, qs: [
        { q: '−6 + (−4) × 3 = ?', c: ['−18', '−30', '6', '18'] },
        { q: 'Solve: 4x − 7 = 21', c: ['x = 7', 'x = 3.5', 'x = 56', 'x = 14'] },
        { q: 'A $40 shirt is 25% off. What is the sale price?', c: ['$30', '$10', '$35', '$15'] },
        { q: 'A circle has a radius of 5 cm. Using π ≈ 3.14, what is its area?', c: ['78.5 cm²', '31.4 cm²', '15.7 cm²', '25 cm²'] },
        { q: 'y is proportional to x. When x = 4, y = 12. What is y when x = 10?', c: ['30', '18', '40', '22'] },
      ]},
      { id: 'G8', name: 'Grade 8', num: 8, qs: [
        { q: '2³ × 2⁴ = ?', c: ['2⁷', '2¹²', '4⁷', '4¹²'] },
        { q: 'What is the slope of the line through (1, 2) and (3, 8)?', c: ['3', '1/3', '6', '2'] },
        { q: 'A right triangle has legs of 6 and 8. How long is the hypotenuse?', c: ['10', '14', '48', '100'] },
        { q: 'Solve the system: y = 2x + 1 and y = x + 4', c: ['(3, 7)', '(1, 3)', '(7, 3)', '(5, 9)'] },
        { q: 'Write 0.00042 in scientific notation.', c: ['4.2 × 10⁻⁴', '4.2 × 10⁴', '4.2 × 10⁻³', '42 × 10⁻⁴'] },
      ]},
      { id: 'ALG1', name: 'Algebra I', num: 9, qs: [
        { q: 'Factor: x² + 5x + 6', c: ['(x + 2)(x + 3)', '(x + 1)(x + 6)', '(x − 2)(x − 3)', '(x + 5)(x + 1)'] },
        { q: 'Solve: x² = 49', c: ['x = 7 or x = −7', 'x = 7 only', 'x = 24.5', 'x = 24.5 or x = −24.5'] },
        { q: 'If f(x) = 2x² − 3, what is f(−2)?', c: ['5', '−11', '11', '13'] },
        { q: 'A population of 100 bacteria doubles every hour. How many are there after 3 hours?', c: ['800', '600', '300', '400'] },
        { q: 'Solve: −2x + 3 > 11', c: ['x < −4', 'x > −4', 'x < 4', 'x > 4'] },
      ]},
      { id: 'GEO', name: 'Geometry', num: 10, qs: [
        { q: 'What is the sum of the interior angles of a hexagon (6 sides)?', c: ['720°', '540°', '360°', '1080°'] },
        { q: 'Two similar triangles have sides in the ratio 1 : 3. The small one has an area of 5. What is the area of the big one?', c: ['45', '15', '135', '8'] },
        { q: 'A right triangle has legs 3 and 4 and hypotenuse 5. Angle A is opposite the side of length 3. What is sin A?', c: ['3/5', '4/5', '3/4', '4/3'] },
        { q: 'What is the distance between the points (1, 1) and (4, 5)?', c: ['5', '7', '√7', '25'] },
        { q: 'An inscribed angle in a circle intercepts an arc of 100°. What is the measure of the angle?', c: ['50°', '100°', '200°', '80°'] },
      ]},
      { id: 'ALG2', name: 'Algebra II', num: 11, qs: [
        { q: '(2 + i)(2 − i) = ?   (i is the imaginary unit, i² = −1)', c: ['5', '3', '4', '4 − i'] },
        { q: 'log₂ 32 = ?', c: ['5', '16', '6', '2.5'] },
        { q: 'Solve: 3^(x + 1) = 27', c: ['x = 2', 'x = 3', 'x = 9', 'x = 8'] },
        { q: 'What is the inverse of f(x) = 2x + 6?', c: ['f⁻¹(x) = (x − 6)/2', 'f⁻¹(x) = x/2 − 6', 'f⁻¹(x) = 1/(2x + 6)', 'f⁻¹(x) = 2x − 6'] },
        { q: 'What are the zeros of f(x) = (x − 1)(x + 2)(x − 4)?', c: ['1, −2, and 4', '−1, 2, and −4', '1, 2, and 4', '−8 only'] },
      ]},
    ],
  },

  ela: {
    name: 'Reading & Writing', emoji: '📖', minutes: '15–25',
    intro: 'Read each short passage carefully. You can scroll back up to it while you answer.',
    levels: [
      { id: 'G5', name: 'Grade 5', num: 5, passage: 'Every spring, Maya planted tomatoes in the corner of her yard. This year, the plants grew tall but made no fruit. Maya checked the soil and gave them more water, but nothing changed. Finally, her neighbor pointed out that a new fence now blocked the afternoon sun. Maya dug up three plants and moved them to the sunny side of the yard. Two weeks later, small green tomatoes appeared on the moved plants, while the others stayed bare.', qs: [
        { q: 'What is the main problem in the passage?', c: ['The tomato plants grow but make no fruit.', 'Maya\'s neighbor builds a fence.', 'The soil in the yard is too dry.', 'Maya does not like tomatoes.'] },
        { q: 'What can you infer about tomato plants?', c: ['They need sunlight to make fruit.', 'They grow best in shade.', 'They need more water than other plants.', 'They only grow next to fences.'] },
        { q: 'Which detail BEST supports that inference?', c: ['"Two weeks later, small green tomatoes appeared on the moved plants, while the others stayed bare."', 'Every spring, Maya planted tomatoes.', 'Maya checked the soil and gave them more water.', 'The plants grew tall.'] },
        { q: 'In the last sentence, "bare" means:', c: ['without anything on them', 'cold', 'brightly colored', 'very tall'] },
        { q: 'Which sentence is punctuated correctly?', c: ['My sister, who loves soccer, scored two goals.', 'My sister who loves soccer, scored two goals.', 'My sister, who loves soccer scored, two goals.', 'My sister who, loves soccer, scored two goals.'] },
      ]},
      { id: 'G6', name: 'Grade 6', num: 6, passage: 'A honeybee that finds a good patch of flowers does not keep the news to herself. Back at the hive, she performs a "waggle dance," running in a straight line while shaking her body, then looping around to repeat it. The angle of her run shows the direction of the flowers compared to the sun. The length of the waggle shows the distance: the longer she waggles, the farther away the food. Scientists once doubted that insects could share such precise information, but experiments that moved food to new locations confirmed that bees follow the dance\'s directions.', qs: [
        { q: 'What is the central idea of the passage?', c: ['Honeybees use a dance to tell other bees where food is.', 'Honeybees prefer flowers that grow near the sun.', 'Scientists do not trust experiments about insects.', 'Bees dance to keep warm inside the hive.'] },
        { q: 'According to the passage, what does the LENGTH of the waggle show?', c: ['How far away the food is', 'Which direction the food is', 'How much food there is', 'What kind of flowers they are'] },
        { q: 'Why does the author mention the experiments?', c: ['To show evidence that the dance really shares location', 'To explain how bees make honey', 'To argue that scientists are often wrong', 'To describe how to move a beehive'] },
        { q: 'Which word means almost the same as "precise"?', c: ['exact', 'quick', 'secret', 'simple'] },
        { q: 'Choose the correct verb: "Each of the students ___ a notebook."', c: ['has', 'have', 'are having', 'were having'] },
      ]},
      { id: 'G7', name: 'Grade 7', num: 7, passage: 'Many middle and high schools start classes before 8:00 a.m. Supporters say early starts leave time for after-school sports and jobs. However, sleep researchers point out that teenagers\' body clocks shift during puberty, making it hard for them to fall asleep before about 11:00 p.m. When school begins early, many students get far less than the eight to ten hours of sleep that experts recommend. Districts that moved start times later have reported better attendance and fewer car accidents among teen drivers. Schedules for sports can be adjusted; students\' biology cannot.', qs: [
        { q: 'What is the author\'s main claim?', c: ['Schools should start later so teenagers can get enough sleep.', 'After-school sports are more important than sleep.', 'Teenagers should go to bed earlier.', 'Schools should end the school day earlier.'] },
        { q: 'How does the author handle the opposing view?', c: ['States it, then argues that sports schedules can change', 'Ignores it completely', 'Agrees with it in the end', 'Says that people who hold it are lazy'] },
        { q: 'Which evidence BEST supports the author\'s claim?', c: ['Districts with later start times reported better attendance and fewer teen car accidents.', 'Many schools start classes before 8:00 a.m.', 'Early starts leave time for sports and jobs.', 'Experts recommend sleep.'] },
        { q: 'What is the effect of the last sentence, "Schedules for sports can be adjusted; students\' biology cannot"?', c: ['It uses contrast to stress that one problem is easier to fix than the other.', 'It introduces a new topic for the next paragraph.', 'It shows the author is unsure of the claim.', 'It gives a statistic to support the claim.'] },
        { q: 'Which sentence is written correctly, with no dangling or misplaced modifier?', c: ['Running to the bus, Jamal dropped his phone.', 'Running to the bus, the phone fell from Jamal\'s pocket.', 'Running to the bus, Jamal\'s phone was dropped.', 'Running to the bus, the phone was dropped by Jamal.'] },
      ]},
      { id: 'G8', name: 'Grade 8', num: 8, passage: 'The house on Linden Street had been empty for three winters. Its shutters hung like tired eyelids, and the porch steps sagged in the middle, as if something heavy had sat there for years and only recently gotten up. Every afternoon, Theo walked past it slowly. He told his friends he was looking for the ghost everyone talked about. The truth was simpler: it was the house where his grandmother had lived, and he was still waiting for her to open the door.', qs: [
        { q: 'The simile "shutters hung like tired eyelids" mainly creates a feeling of:', c: ['weariness and neglect', 'danger and fear', 'excitement and energy', 'humor and silliness'] },
        { q: 'What is the effect of the final sentence?', c: ['It reveals Theo\'s real reason, which changes how the earlier details read.', 'It proves the house is haunted.', 'It shows that Theo is lying to the reader.', 'It describes the house\'s appearance in more detail.'] },
        { q: 'What can you infer about Theo?', c: ['He misses his grandmother and hasn\'t fully accepted that she is gone.', 'He wants to buy the house.', 'He is afraid of ghosts.', 'He has never been inside the house.'] },
        { q: 'Which statement BEST expresses a theme of the passage?', c: ['Grief can make people hold on to places tied to the people they lost.', 'Old houses should be torn down.', 'Friends should always tell each other the truth.', 'Ghost stories are usually true.'] },
        { q: 'In "Swimming in the lake is Ana\'s favorite summer activity," which word is a gerund?', c: ['Swimming', 'lake', 'favorite', 'activity'] },
      ]},
      { id: 'HS', name: 'High school (Grades 9–10)', num: 9, passage: 'It seems obvious that more choices make people happier: if you can pick from fifty kinds of jam instead of six, surely you will find one you like. Yet in one well-known study, shoppers who saw a display of twenty-four jams were far less likely to buy any jam than shoppers who saw only six. Researchers suggested that an abundance of options can produce paralysis rather than freedom; when every choice carries the possibility of a better alternative left behind, deciding becomes a burden. Critics, however, note that later attempts to repeat the study have produced mixed results, which suggests the effect may depend heavily on context.', qs: [
        { q: 'What is the purpose of the first sentence?', c: ['To present a common belief that the passage will challenge', 'To state the author\'s final conclusion', 'To give the results of the study', 'To criticize jam companies'] },
        { q: 'As used in the passage, "paralysis" means:', c: ['being unable to act or decide', 'a muscle injury', 'great happiness', 'careful planning'] },
        { q: 'What does the final sentence do?', c: ['Qualifies the claim by noting the evidence is uncertain', 'Proves the study was completely wrong', 'Adds a second example that supports the study', 'Restates the first sentence in different words'] },
        { q: 'Which statement would the author MOST likely agree with?', c: ['More options don\'t always make decisions easier, but the effect isn\'t proven in every situation.', 'People are always happier with fewer choices.', 'Stores should only sell six kinds of any product.', 'Scientific studies can never be trusted.'] },
        { q: 'Which sentence uses parallel structure correctly?', c: ['She likes hiking, swimming, and biking.', 'She likes hiking, to swim, and biking.', 'She likes to hike, swimming, and rode bikes.', 'She likes hiking, swims, and to bike.'] },
      ]},
    ],
  },

  science: {
    name: 'Science', emoji: '🔬', minutes: '10–15',
    intro: 'These cover middle school science topics in both Kentucky and Tennessee. Pick "I don\'t know" instead of guessing.',
    levels: [
      { id: 'G6', name: 'Grade 6', num: 6, qs: [
        { q: 'In the food chain grass → rabbit → fox, the rabbit is a:', c: ['primary consumer', 'producer', 'secondary consumer', 'decomposer'] },
        { q: 'Where does almost all the energy in most ecosystems first come from?', c: ['The Sun', 'The soil', 'Water', 'Decomposers'] },
        { q: 'What happens to energy as it moves up a food chain?', c: ['Most of it is lost as heat at each level, so less passes on.', 'It increases at each level.', 'It stays exactly the same.', 'It turns into water.'] },
        { q: 'Which statement describes CLIMATE rather than weather?', c: ['Summers in the region are usually hot and humid.', 'It is raining right now.', 'A storm is expected tomorrow afternoon.', 'This morning was foggy.'] },
        { q: 'When a cold air mass pushes into a warm, moist air mass, what usually happens?', c: ['The warm air is forced upward, often forming clouds and storms.', 'The sky always clears up.', 'The air masses mix with no change in weather.', 'The temperature rises quickly.'] },
      ]},
      { id: 'G7', name: 'Grade 7', num: 7, qs: [
        { q: 'Which part of a plant cell carries out photosynthesis?', c: ['Chloroplast', 'Nucleus', 'Cell membrane', 'Vacuole'] },
        { q: 'Which of these is a CHEMICAL change?', c: ['Iron rusting', 'Ice melting', 'Sugar dissolving in water', 'Cutting paper'] },
        { q: 'What are the products of photosynthesis?', c: ['Glucose (sugar) and oxygen', 'Carbon dioxide and water', 'Oxygen and carbon dioxide', 'Water and sunlight'] },
        { q: 'Which two body systems work together to deliver oxygen to your cells?', c: ['Respiratory and circulatory', 'Digestive and skeletal', 'Nervous and muscular', 'Skeletal and respiratory'] },
        { q: 'In pea plants, B (purple) is dominant over b (white). If you cross Bb × bb, what is the chance an offspring is white?', c: ['50%', '25%', '75%', '0%'] },
      ]},
      { id: 'G8', name: 'Grade 8', num: 8, qs: [
        { q: 'A box is pushed with 10 N to the right and 4 N to the left. What is the net force?', c: ['6 N to the right', '14 N to the right', '6 N to the left', '0 N'] },
        { q: 'A 2 kg cart speeds up at 3 m/s². What force is acting on it? (F = m × a)', c: ['6 N', '1.5 N', '5 N', '0.67 N'] },
        { q: 'If a wave\'s frequency goes up while its speed stays the same, its wavelength:', c: ['gets shorter', 'gets longer', 'stays the same', 'becomes zero'] },
        { q: 'In undisturbed layers of sedimentary rock, where is the OLDEST layer usually found?', c: ['At the bottom', 'At the top', 'In the middle', 'It is random'] },
        { q: 'Over many generations, insects become resistant to a pesticide. What BEST explains this?', c: ['Insects with resistance survived and reproduced more, passing the trait on.', 'Each insect chose to become resistant.', 'The pesticide taught the insects to resist it.', 'The pesticide got weaker over time.'] },
      ]},
      { id: 'HS', name: 'High school (Biology, Chemistry, Physics)', num: 9, qs: [
        { q: 'An element\'s atomic number equals its number of:', c: ['protons', 'neutrons', 'electrons plus neutrons', 'protons plus neutrons'] },
        { q: 'Which chemical equation is balanced?', c: ['2H₂ + O₂ → 2H₂O', 'H₂ + O₂ → H₂O', 'H₂ + O₂ → 2H₂O', '2H₂ + 2O₂ → 2H₂O'] },
        { q: 'What is the process of making mRNA from DNA called?', c: ['Transcription', 'Translation', 'Replication', 'Mutation'] },
        { q: 'A 2 kg ball moves at 3 m/s. What is its kinetic energy? (KE = ½mv²)', c: ['9 J', '6 J', '3 J', '18 J'] },
        { q: 'Mitosis produces:', c: ['two cells genetically identical to the parent cell', 'four cells with half the chromosomes', 'two cells with half the chromosomes', 'one larger cell'] },
      ]},
    ],
  },
};

// ---- Second batch: 5 more per level ----
(function () {
  const L = (subj, id) => window.SUMMIT_LEVELS[subj].levels.find(l => l.id === id);
  const add = (subj, id, qs) => L(subj, id).qs.push(...qs);
  const passage = (id, text, qs) => { const l = L('ela', id); (l.more = l.more || []).push({ passage: text, qs }); };

  add('math', 'G5', [
    { q: '5/6 − 1/3 = ?', c: ['1/2', '4/3', '1/3', '2/3'] },
    { q: '0.6 × 0.3 = ?', c: ['0.18', '1.8', '0.9', '0.018'] },
    { q: 'Which number is the greatest?', c: ['0.45', '0.405', '0.045', '0.4'] },
    { q: '4 × 2/3 = ?', c: ['8/3', '8/12', '6/3', '2/12'] },
    { q: 'A rectangle is 7 ft long and 2.5 ft wide. What is its area?', c: ['17.5 ft²', '9.5 ft²', '19 ft²', '14.5 ft²'] },
  ]);
  add('math', 'G6', [
    { q: '3² + 4 × 2 = ?', c: ['17', '26', '14', '22'] },
    { q: 'What is 30% of 80?', c: ['24', '2.4', '26.7', '50'] },
    { q: 'A recipe uses 2 cups of flour for every 3 cups of milk. How much flour goes with 12 cups of milk?', c: ['8 cups', '6 cups', '18 cups', '11 cups'] },
    { q: 'Which expression is equal to 3(x + 4)?', c: ['3x + 12', '3x + 4', 'x + 12', '3x + 7'] },
    { q: 'What is |−9|, the absolute value of −9?', c: ['9', '−9', '0', '1/9'] },
  ]);
  add('math', 'G7', [
    { q: '(−3) × (−5) − 4 = ?', c: ['11', '−19', '19', '−11'] },
    { q: 'Solve: −3x + 5 = 20', c: ['x = −5', 'x = 5', 'x = −25/3', 'x = 15'] },
    { q: 'On a map, 1 inch stands for 20 miles. Two towns are 3.5 inches apart on the map. How far apart are they really?', c: ['70 miles', '23.5 miles', '60 miles', '35 miles'] },
    { q: 'A bag has 3 red, 5 blue, and 2 green marbles. What is the probability of picking a blue marble?', c: ['1/2', '5/8', '1/5', '3/10'] },
    { q: 'Simplify: 2(3x − 1) + 4x', c: ['10x − 2', '10x − 1', '6x + 2', '10x + 2'] },
  ]);
  add('math', 'G8', [
    { q: '3⁵ ÷ 3² = ?', c: ['3³', '3⁷', '1³', '3¹⁰'] },
    { q: '√81 + ∛8 = ?', c: ['11', '13', '12', '17'] },
    { q: 'Which line has a slope of −2 and crosses the y-axis at 5?', c: ['y = −2x + 5', 'y = 5x − 2', 'y = 2x + 5', 'y = −2x − 5'] },
    { q: 'Solve: 3(x − 2) = x + 8', c: ['x = 7', 'x = 5', 'x = 3', 'x = 1'] },
    { q: 'A cylinder has a radius of 3 cm and a height of 10 cm. Using π ≈ 3.14, what is its volume?', c: ['282.6 cm³', '94.2 cm³', '188.4 cm³', '90 cm³'] },
  ]);
  add('math', 'ALG1', [
    { q: 'Factor: x² − 9', c: ['(x + 3)(x − 3)', '(x − 3)(x − 3)', '(x + 9)(x − 1)', '(x − 9)(x + 1)'] },
    { q: 'Solve: x² − 5x + 6 = 0', c: ['x = 2 or x = 3', 'x = −2 or x = −3', 'x = 1 or x = 6', 'x = −1 or x = 6'] },
    { q: 'What is the slope of the line 2x + 3y = 12?', c: ['−2/3', '2/3', '−3/2', '4'] },
    { q: 'Multiply: (2x³)(5x²)', c: ['10x⁵', '7x⁵', '10x⁶', '7x⁶'] },
    { q: 'Which function shows exponential growth?', c: ['y = 3 · 2ˣ', 'y = 3x + 2', 'y = 2x²', 'y = x/3'] },
  ]);
  add('math', 'GEO', [
    { q: 'Each exterior angle of a regular polygon is 40°. How many sides does it have?', c: ['9', '8', '10', '12'] },
    { q: 'What is the midpoint of the segment from (2, 3) to (8, 7)?', c: ['(5, 5)', '(6, 4)', '(10, 10)', '(3, 2)'] },
    { q: 'A circle has the equation (x − 2)² + (y + 1)² = 16. What are its center and radius?', c: ['Center (2, −1), radius 4', 'Center (−2, 1), radius 4', 'Center (2, −1), radius 16', 'Center (−2, 1), radius 16'] },
    { q: 'In a 30°-60°-90° triangle, the side across from the 30° angle is 5. How long is the hypotenuse?', c: ['10', '5√3', '5√2', '2.5'] },
    { q: 'A cone has a radius of 3 and a height of 4. What is its volume?', c: ['12π', '36π', '4π', '16π'] },
  ]);
  add('math', 'ALG2', [
    { q: 'i² + i⁴ = ?   (i is the imaginary unit, i² = −1)', c: ['0', '2', '−2', '2i'] },
    { q: 'Solve: log₁₀ x = 3', c: ['x = 1000', 'x = 30', 'x = 0.3', 'x = 3'] },
    { q: 'What is the vertex of y = (x − 3)² + 2?', c: ['(3, 2)', '(−3, 2)', '(3, −2)', '(2, 3)'] },
    { q: 'Simplify (x² − 4)/(x − 2), when x ≠ 2.', c: ['x + 2', 'x − 2', 'x² − 2', 'x + 4'] },
    { q: 'What is the sum of the first 5 terms of the geometric sequence 1, 2, 4, 8, …?', c: ['31', '16', '32', '15'] },
  ]);

  add('science', 'G6', [
    { q: 'Which of these is a decomposer?', c: ['Mushroom', 'Hawk', 'Oak tree', 'Deer'] },
    { q: 'Two species compete when they:', c: ['need the same limited resource, like food or space', 'eat each other', 'help each other survive', 'live in different ecosystems'] },
    { q: 'What powers the water cycle?', c: ['Energy from the Sun, along with gravity', 'The Moon\'s light', 'Earth\'s magnetic field', 'Heat from volcanoes only'] },
    { q: 'Why do coastal cities usually have milder temperatures than inland cities?', c: ['Water heats up and cools down more slowly than land.', 'Oceans make their own heat.', 'Coastal cities are closer to the Sun.', 'There are never clouds over the ocean.'] },
    { q: 'What is a watershed?', c: ['An area of land that drains into the same river, lake, or other body of water', 'A building that stores water', 'A dam on a river', 'A cloud that is about to rain'] },
  ]);
  add('science', 'G7', [
    { q: 'Which cell part releases energy from food?', c: ['Mitochondrion', 'Ribosome', 'Cell wall', 'Vacuole'] },
    { q: 'A chemical reaction happens in a sealed container. The total mass inside:', c: ['stays the same', 'increases', 'decreases', 'doubles'] },
    { q: 'What is the basic unit of life?', c: ['The cell', 'The atom', 'The organ', 'The tissue'] },
    { q: 'Water (H₂O) is an example of a:', c: ['compound', 'element', 'mixture', 'single atom'] },
    { q: 'Which process releases energy from glucose inside cells?', c: ['Cellular respiration', 'Photosynthesis', 'Transpiration', 'Evaporation'] },
  ]);
  add('science', 'G8', [
    { q: 'A car travels 150 km in 3 hours. What is its average speed?', c: ['50 km/h', '450 km/h', '153 km/h', '30 km/h'] },
    { q: 'According to Newton\'s third law, when you push on a wall:', c: ['the wall pushes back on you with an equal force in the opposite direction', 'the wall does not push back', 'the wall pushes back with a smaller force', 'the wall pulls you toward it'] },
    { q: 'Which kind of wave can travel through empty space?', c: ['Light', 'Sound', 'Ocean waves', 'A wave on a rope'] },
    { q: 'Fossils of the same land animal are found on continents now separated by an ocean. This is evidence that:', c: ['the continents were once joined and have moved', 'the animal could swim across oceans', 'the oceans are getting smaller', 'all fossils are the same age'] },
    { q: 'What causes the seasons on Earth?', c: ['The tilt of Earth\'s axis', 'Earth\'s changing distance from the Sun', 'The Moon blocking sunlight', 'Changes in the Sun\'s brightness'] },
  ]);
  add('science', 'HS', [
    { q: 'What is the pH of a neutral solution at 25 °C?', c: ['7', '0', '14', '1'] },
    { q: 'Which type of bond forms when two atoms share pairs of electrons?', c: ['Covalent', 'Ionic', 'Metallic', 'Hydrogen'] },
    { q: 'How many mRNA bases make up one codon?', c: ['3', '2', '4', '1'] },
    { q: 'Which of these is a vector quantity?', c: ['Velocity', 'Speed', 'Mass', 'Temperature'] },
    { q: 'How many moles are in 36 g of water? (Molar mass of H₂O = 18 g/mol)', c: ['2', '0.5', '18', '648'] },
  ]);

  passage('G5', 'Leo found a small brown dog shivering under the slide at the park. It had a red collar but no tag. Leo wanted to take it home and keep it, but his mom said its owner was probably worried sick. Together they made signs with a photo of the dog and hung them around the neighborhood. The next morning, a girl knocked on their door, holding one of the signs. When the dog saw her, its whole body wagged.', [
    { q: 'Why does Leo\'s mom want to make signs instead of keeping the dog?', c: ['She thinks the dog\'s owner is looking for it.', 'She does not like dogs.', 'The dog is too small to keep.', 'Leo already has a dog.'] },
    { q: 'What can you infer from "its whole body wagged"?', c: ['The dog was very happy to see the girl.', 'The dog was still cold.', 'The dog was afraid of the girl.', 'The dog did not know the girl.'] },
    { q: 'Which word BEST describes Leo\'s mom in the passage?', c: ['thoughtful', 'lazy', 'angry', 'careless'] },
    { q: 'In the first sentence, "shivering" most likely means:', c: ['shaking from cold or fear', 'sleeping deeply', 'barking loudly', 'running fast'] },
    { q: 'Which sentence is written correctly?', c: ['They\'re going to the park after school.', 'Their going to the park after school.', 'There going to the park after school.', 'Theyre going to the park after school.'] },
  ]);
  passage('G6', 'An octopus has no shell, so hiding is one of its best defenses. Special cells in its skin hold tiny sacs of colored pigment. By tightening or relaxing the muscles around these sacs, an octopus can change its color in less than a second. Some octopuses can also raise small bumps on their skin to match the texture of rocks or coral. Oddly, scientists think most octopuses are colorblind, so exactly how they match colors so well is still a mystery.', [
    { q: 'What is the central idea of the passage?', c: ['Octopuses can quickly change how they look in order to hide.', 'Octopuses are the smartest animals in the ocean.', 'Octopuses live only near coral reefs.', 'Scientists have solved every mystery about octopuses.'] },
    { q: 'According to the passage, how does an octopus change color?', c: ['By tightening or relaxing muscles around sacs of pigment', 'By eating colorful food', 'By shedding its skin', 'By swimming into darker water'] },
    { q: 'Why does the author include the fact that octopuses are probably colorblind?', c: ['To show that part of how they camouflage is still unexplained', 'To prove that octopuses cannot really change color', 'To explain why octopuses have no shell', 'To compare octopuses with fish'] },
    { q: 'The word "Oddly" tells the reader that the next fact is:', c: ['surprising', 'frightening', 'unimportant', 'false'] },
    { q: 'Choose the correct pronoun: "Mia and ___ went to the aquarium."', c: ['I', 'me', 'myself', 'mine'] },
  ]);
  passage('G7', 'Cities should plant more trees along their streets. On a summer afternoon, shaded pavement can be more than 20 degrees cooler than pavement in full sun, which helps protect people who don\'t have air conditioning. Trees also soak up rainwater that would otherwise rush into storm drains and cause flooding. Some people argue that trees cost too much to plant and care for. But a tree is an investment: over its lifetime, it can save a city more in cooling and flood repairs than it costs. A city that skips trees isn\'t saving money. It is just paying the bill later.', [
    { q: 'What is the author\'s main claim?', c: ['Cities should plant more trees along their streets.', 'Trees cost too much for most cities.', 'Everyone should have air conditioning.', 'Cities should build bigger storm drains.'] },
    { q: 'Which reason does the author give to support the claim?', c: ['Trees soak up rainwater that could cause flooding.', 'Trees make cities quieter.', 'Trees attract tourists.', 'Trees are easy to plant.'] },
    { q: 'How does the author respond to the argument about cost?', c: ['By arguing that trees save more money over time than they cost', 'By agreeing that trees are too expensive', 'By saying that money does not matter', 'By ignoring the argument'] },
    { q: 'As used in the passage, an "investment" is something that:', c: ['costs money now but pays off later', 'wastes money', 'is given away for free', 'loses value every year'] },
    { q: 'Which sentence uses a semicolon correctly?', c: ['I wanted to play outside; it was raining too hard.', 'I wanted to play; outside, but it was raining.', 'Because it was raining; I stayed inside.', 'I wanted; to play outside in the rain.'] },
  ]);
  passage('G8', 'The sign at the trailhead said the hike took two hours. Dad glanced at it and laughed. "Two hours for beginners," he said, tightening his boot laces. "We\'ll be back in one." Four hours later, we limped into the parking lot, sunburned and out of water. Dad was quiet the whole drive home. As we pulled into the driveway, he finally spoke. "Next time," he said, "we read the whole sign." I didn\'t remind him that the bottom line had said, in bold letters, STEEP AND ROCKY: ALLOW EXTRA TIME.', [
    { q: 'Who is telling the story?', c: ['Dad\'s child, in first person', 'Dad, in first person', 'An outside narrator, in third person', 'The person who made the sign'] },
    { q: 'Dad says they will be back in one hour. Why is this ironic?', c: ['The hike ends up taking even longer than the sign said.', 'Dad was joking and never planned to hike.', 'The hike takes only half an hour.', 'The sign had the wrong time on it.'] },
    { q: 'What does Dad\'s silence on the drive home suggest?', c: ['He is embarrassed about being wrong.', 'He is angry at the narrator.', 'He is planning another hike for tomorrow.', 'He did not notice anything went wrong.'] },
    { q: 'Why does the narrator end with the bottom line of the sign?', c: ['To show that the trouble could have been avoided', 'To prove that the sign was wrong', 'To introduce a new character', 'To explain how to read a map'] },
    { q: 'Which sentence is in the passive voice?', c: ['The cookies were eaten by the dog.', 'The dog ate the cookies.', 'The dog is eating the cookies.', 'The dog will eat the cookies.'] },
  ]);
  passage('HS', 'Each new technology seems to arrive with a prophecy of mass unemployment. In the early 1800s, some English textile workers smashed the new machines, certain their livelihoods were finished. Many of those individual workers did suffer. Yet over the following century, cheaper cloth helped create new kinds of work, and total employment grew. This history is often used to dismiss today\'s worries about artificial intelligence. But history rhymes; it does not repeat. The question is not only whether new jobs will eventually appear, but how long the transition takes, and who pays its costs in the meantime.', [
    { q: 'What is the author\'s main point?', c: ['Past job recoveries don\'t settle the question; the length and cost of the change matter too.', 'New technology always destroys jobs for good.', 'Artificial intelligence will certainly create more jobs than it destroys.', 'Workers should smash machines that threaten their jobs.'] },
    { q: '"History rhymes; it does not repeat" suggests that:', c: ['the past shows patterns, but new situations are never exactly the same', 'history is best understood through poetry', 'the same events always happen twice', 'the past has nothing to teach us'] },
    { q: 'Why does the author include "Many of those individual workers did suffer"?', c: ['To admit that the change had real costs, even if things improved overall', 'To prove that the machines were a mistake', 'To blame the workers for their problems', 'To change the subject to modern jobs'] },
    { q: 'As used in the passage, "prophecy" most nearly means:', c: ['prediction', 'law', 'celebration', 'apology'] },
    { q: 'Which sentence is punctuated correctly?', c: ['The study had one clear flaw: its sample was too small.', 'The study had: one clear flaw, its sample was too small.', 'The study had one clear flaw, its sample was too small.', 'The study had one clear flaw; because its sample was too small.'] },
  ]);
})();

// ---- Third batch: 15 more per level (25 total). Rows are [question, correct, wrong, wrong, wrong] ----
(function () {
  const L = (subj, id) => window.SUMMIT_LEVELS[subj].levels.find(l => l.id === id);
  const toQs = rows => rows.map(([q, ...c]) => ({ q, c }));
  const add = (subj, id, rows) => L(subj, id).qs.push(...toQs(rows));
  const passage = (id, text, rows) => { const l = L('ela', id); (l.more = l.more || []).push({ passage: text, qs: toQs(rows) }); };

  add('math', 'G5', [
    ['2/5 + 1/4 = ?', '13/20', '3/9', '3/20', '1/2'],
    ['7/8 − 1/2 = ?', '3/8', '6/6', '6/8', '5/8'],
    ['3.6 ÷ 0.9 = ?', '4', '0.4', '40', '2.7'],
    ['12.4 + 3.75 = ?', '16.15', '15.15', '4.99', '16.79'],
    ['2/3 × 3/5 = ?', '2/5', '5/8', '10/9', '5/15'],
    ['6 ÷ 1/3 = ?', '18', '2', '1/18', '9'],
    ['What is 3.872 rounded to the nearest tenth?', '3.9', '3.87', '3.8', '4.0'],
    ['In 4.073, what is the value of the 7?', '7 hundredths', '7 tenths', '7 thousandths', '7 ones'],
    ['468 ÷ 12 = ?', '39', '36', '42', '390'],
    ['5.2 × 100 = ?', '520', '52', '5,200', '0.052'],
    ['How many centimeters are in 3.5 meters?', '350', '35', '3,500', '0.035'],
    ['Start at (0, 0) on a graph. Move 4 units right and 2 units up. Where are you?', '(4, 2)', '(2, 4)', '(4, 0)', '(6, 0)'],
    ['2 1/2 + 1 3/4 = ?', '4 1/4', '3 2/3', '3 1/4', '4 1/2'],
    ['(8 + 4) ÷ 3 × 2 = ?', '8', '2', '6', '16'],
    ['A box has a volume of 48 cubic inches. Its bottom has an area of 12 square inches. How tall is it?', '4 inches', '36 inches', '60 inches', '6 inches'],
  ]);
  add('math', 'G6', [
    ['What is the greatest common factor of 24 and 36?', '12', '6', '72', '4'],
    ['What is the least common multiple of 6 and 8?', '24', '48', '14', '2'],
    ['Which expression means "5 less than twice a number n"?', '2n − 5', '5 − 2n', '2(n − 5)', '2n + 5'],
    ['Solve: x + 9 = 15', 'x = 6', 'x = 24', 'x = 135', 'x = 9'],
    ['Which list goes from least to greatest?', '−5, −3, 0, 2', '−3, −5, 0, 2', '0, 2, −3, −5', '2, 0, −3, −5'],
    ['What is the median of 3, 9, 4, 15, and 8?', '8', '4', '7.8', '12'],
    ['18 is 25% of what number?', '72', '4.5', '43', '450'],
    ['A car goes 180 miles in 3 hours. At the same speed, how far does it go in 5 hours?', '300 miles', '360 miles', '240 miles', '900 miles'],
    ['What is the surface area of a cube with sides 3 cm long?', '54 cm²', '27 cm²', '36 cm²', '9 cm²'],
    ['What is 4a − 3 when a = 5?', '17', '42', '8', '23'],
    ['2⁴ = ?', '16', '8', '6', '32'],
    ['7.2 ÷ 0.08 = ?', '90', '9', '0.9', '900'],
    ['A parallelogram has a base of 9 in and a height of 4 in. What is its area?', '36 in²', '18 in²', '26 in²', '13 in²'],
    ['Which ratio is equivalent to 6 : 8?', '9 : 12', '8 : 6', '10 : 12', '12 : 14'],
    ['How far apart are −4 and 7 on a number line?', '11 units', '3 units', '4 units', '28 units'],
  ]);
  add('math', 'G7', [
    ['−15 ÷ (−3) = ?', '5', '−5', '−18', '45'],
    ['−7 − (−12) = ?', '5', '−19', '−5', '19'],
    ['A meal costs $60. You leave a 20% tip. What is the total?', '$72', '$62', '$80', '$12'],
    ['A price goes from $50 up to $65. What is the percent increase?', '30%', '15%', '23%', '65%'],
    ['A circle has a diameter of 10 cm. Using π ≈ 3.14, what is its circumference?', '31.4 cm', '78.5 cm', '15.7 cm', '62.8 cm'],
    ['Two angles are supplementary. One is 65°. What is the other?', '115°', '25°', '295°', '65°'],
    ['Solve: 2x + 5 > 13', 'x > 4', 'x < 4', 'x > 9', 'x > 16'],
    ['You put $200 in an account with 5% simple interest per year. How much interest do you earn in 3 years?', '$30', '$10', '$15', '$230'],
    ['3 notebooks cost $4.50. In y = kx, where x is notebooks and y is cost in dollars, what is k?', '1.5', '0.67', '13.5', '3'],
    ['You flip a coin and roll a 6-sided number cube. What is the probability of heads and a 6?', '1/12', '1/8', '2/3', '1/6'],
    ['−2/3 × 3/4 = ?', '−1/2', '1/2', '−8/9', '−5/12'],
    ['Factor: 6x + 18', '6(x + 3)', '6(x + 18)', '3(x + 6)', '2(3x + 18)'],
    ['A triangular prism has a base area of 12 cm² and a height of 10 cm. What is its volume?', '120 cm³', '60 cm³', '22 cm³', '40 cm³'],
    ['The temperature is −8°F and rises 15 degrees. What is it now?', '7°F', '−23°F', '23°F', '−7°F'],
    ['You want to know what all students at a school think. Which sample is best?', '50 students picked at random from the full school list', '50 students who are all in the band', 'The first 50 students to arrive in the morning', '50 friends of the class president'],
  ]);
  add('math', 'G8', [
    ['Which number is irrational?', '√10', '√16', '0.75', '1/3'],
    ['Simplify: (x²)³', 'x⁶', 'x⁵', 'x⁸', '3x²'],
    ['5⁻² = ?', '1/25', '−25', '−10', '1/10'],
    ['A right triangle has a hypotenuse of 13 and one leg of 5. How long is the other leg?', '12', '8', '18', '√194'],
    ['Reflect the point (3, −2) over the x-axis. Where does it land?', '(3, 2)', '(−3, −2)', '(−3, 2)', '(−2, 3)'],
    ['Two angles of a triangle are 50° and 60°. What is the third?', '70°', '110°', '250°', '80°'],
    ['Solve: 5x − 4 = 3x + 10', 'x = 7', 'x = 3', 'x = 1.75', 'x = 14'],
    ['How many solutions does 2x + 3 = 2x + 7 have?', 'None', 'One', 'Two', 'Infinitely many'],
    ['(3 × 10⁴)(2 × 10³) = ?', '6 × 10⁷', '6 × 10¹²', '5 × 10⁷', '6 × 10¹'],
    ['What is the volume of a sphere with radius 3? (V = 4/3 · πr³)', '36π', '12π', '27π', '108π'],
    ['Which set of points is a function?', '(1, 2), (2, 3), (3, 3)', '(1, 2), (1, 3), (2, 4)', '(4, 1), (4, 2), (4, 3)', '(2, 5), (3, 6), (2, 7)'],
    ['A line crosses two parallel lines. One angle is 70°. What is its corresponding angle?', '70°', '110°', '20°', '90°'],
    ['√50 is between which two whole numbers?', '7 and 8', '5 and 6', '6 and 7', '24 and 26'],
    ['A taxi charges $3 plus $2 per mile. Which equation gives the cost C for m miles?', 'C = 2m + 3', 'C = 3m + 2', 'C = 5m', 'C = 2m − 3'],
    ['Solve the system: x + y = 10 and x − y = 4', '(7, 3)', '(3, 7)', '(6, 4)', '(8, 2)'],
  ]);
  add('math', 'ALG1', [
    ['Multiply: (x + 4)(x − 2)', 'x² + 2x − 8', 'x² − 8', 'x² + 6x − 8', 'x² − 2x − 8'],
    ['What is the y-intercept of y = x² − 4x + 7?', '7', '−4', '1', '4'],
    ['What is the x-coordinate of the vertex of y = x² − 6x + 5?', '3', '−3', '6', '5'],
    ['What is the 10th term of the arithmetic sequence 5, 8, 11, …?', '32', '35', '30', '29'],
    ['Subtract: (4x² + 3x − 1) − (x² − 2x + 5)', '3x² + 5x − 6', '3x² + x + 4', '3x² + 5x + 4', '5x² + x − 6'],
    ['Solve: |x − 3| = 5', 'x = 8 or x = −2', 'x = 8 only', 'x = 2 or x = −8', 'x = 8 or x = 2'],
    ['Simplify: √72', '6√2', '2√6', '36√2', '8√9'],
    ['How many real solutions does x² + 2x + 5 = 0 have?', '0', '1', '2', '3'],
    ['Which line goes through (0, 4) and (2, 0)?', 'y = −2x + 4', 'y = 2x + 4', 'y = −2x + 2', 'y = −½x + 4'],
    ['$500 grows 4% per year. Which expression gives the amount after t years?', '500(1.04)ᵗ', '500(0.04)ᵗ', '500 + 1.04t', '500(1.4)ᵗ'],
    ['Solve A = ½bh for h.', 'h = 2A/b', 'h = A/(2b)', 'h = Ab/2', 'h = 2b/A'],
    ['What number makes x² + 6x + ___ a perfect square?', '9', '3', '36', '12'],
    ['Which line is parallel to y = 3x + 1?', 'y = 3x − 4', 'y = −3x + 1', 'y = −⅓x + 1', 'y = ⅓x + 1'],
    ['Solve the system: 2x + y = 7 and x − y = 2', '(3, 1)', '(1, 3)', '(2, 3)', '(4, −1)'],
    ['Simplify: (x³ · x⁴) / x²', 'x⁵', 'x⁶', 'x⁹', 'x¹⁰'],
  ]);
  add('math', 'GEO', [
    ['In a right triangle, the leg opposite angle A is 5 and the leg next to it is 12. What is tan A?', '5/12', '12/5', '5/13', '12/13'],
    ['A circle has a radius of 6. How long is the arc of a 60° central angle?', '2π', '6π', 'π', '12π'],
    ['A 45°-45°-90° triangle has legs of 7. How long is the hypotenuse?', '7√2', '14', '7√3', '3.5'],
    ['A tangent line touches a circle. What angle does it make with the radius at that point?', '90°', '45°', '180°', '60°'],
    ['A line has a slope of 2/3. What is the slope of a line perpendicular to it?', '−3/2', '2/3', '3/2', '−2/3'],
    ['Rotate (2, 5) by 90° counterclockwise around the origin. Where does it land?', '(−5, 2)', '(5, −2)', '(−2, −5)', '(5, 2)'],
    ['Which of these is enough to prove two triangles are congruent?', 'SAS', 'AAA', 'SSA', 'AA'],
    ['What is the surface area of a sphere with radius 5? (SA = 4πr²)', '100π', '25π', '50π', '20π'],
    ['Every side of a box is doubled. Its volume becomes how many times as big?', '8', '2', '4', '6'],
    ['A circle has a radius of 6. What is the area of a 90° sector?', '9π', '36π', '3π', '12π'],
    ['Two angles of a triangle are 40° and 75°. What is the exterior angle at the third corner?', '115°', '65°', '105°', '35°'],
    ['A trapezoid has bases of 6 and 10 and a height of 4. What is its area?', '32', '64', '240', '20'],
    ['One angle of a parallelogram is 70°. What is the angle right next to it?', '110°', '70°', '90°', '20°'],
    ['Which set of lengths can form a triangle?', '5, 7, 10', '2, 3, 6', '4, 4, 8', '1, 5, 7'],
    ['A pyramid has a square base with sides of 6 and a height of 5. What is its volume?', '60', '180', '30', '90'],
  ]);
  add('math', 'ALG2', [
    ['(3 + 2i) + (1 − 5i) = ?', '4 − 3i', '4 + 3i', '4 + 7i', '2 − 3i'],
    ['log₁₀ 2 + log₁₀ 5 = ?', '1', 'log₁₀ 7', '10', '0.7'],
    ['Solve: 2ˣ = 1/8', 'x = −3', 'x = 3', 'x = −4', 'x = 1/3'],
    ['What is the remainder when x³ − 2x + 1 is divided by x − 2?', '5', '−3', '1', '13'],
    ['Solve: √(x + 5) = 4', 'x = 11', 'x = −1', 'x = 21', 'x = 16'],
    ['16^(3/4) = ?', '8', '12', '64', '4'],
    ['If f(x) = x + 1 and g(x) = x², what is f(g(3))?', '10', '16', '12', '9'],
    ['What is the sum of the infinite geometric series 8 + 4 + 2 + 1 + …?', '16', '14', '15', 'It has no sum'],
    ['What is the vertical asymptote of y = 1/(x − 3)?', 'x = 3', 'x = −3', 'y = 3', 'x = 0'],
    ['What is the amplitude of y = 4 sin(2x)?', '4', '2', '8', 'π'],
    ['180° equals how many radians?', 'π', '2π', 'π/2', '180π'],
    ['What are the solutions of x² + 4 = 0?', '2i and −2i', '2 and −2', '−4 only', '4i and −4i'],
    ['What is the domain of f(x) = √(x − 5), using real numbers?', 'x ≥ 5', 'x > 5', 'x ≤ 5', 'All real numbers'],
    ['ln(e³) = ?', '3', 'e³', '3e', '1/3'],
    ['As x gets larger and larger, what happens to y = −x⁴?', 'It goes toward −∞', 'It goes toward ∞', 'It goes toward 0', 'It goes toward −1'],
  ]);

  add('science', 'G6', [
    ['Water vapor cools and turns into liquid water. What is this called?', 'Condensation', 'Evaporation', 'Melting', 'Precipitation'],
    ['What makes an organism a producer?', 'It makes its own food.', 'It eats only plants.', 'It breaks down dead things.', 'It hunts other animals.'],
    ['Which tool measures air pressure?', 'Barometer', 'Thermometer', 'Anemometer', 'Rain gauge'],
    ['A bee gets nectar from a flower and spreads its pollen. Both benefit. What is this relationship?', 'Mutualism', 'Parasitism', 'Predation', 'Competition'],
    ['Which of these is an abiotic (nonliving) part of an ecosystem?', 'Sunlight', 'Grass', 'Bacteria', 'Mushrooms'],
    ['All the wolves are removed from a forest where they hunt deer. What most likely happens to the deer at first?', 'Their population grows.', 'Their population drops to zero.', 'Their population stays exactly the same.', 'They start to hunt other animals.'],
    ['Why does warm air rise?', 'It is less dense than cool air.', 'It is more dense than cool air.', 'It is made of different gases.', 'It is pulled up by the Moon.'],
    ['Your hand gets hot when it touches a warm pan. What kind of heat transfer is this?', 'Conduction', 'Convection', 'Radiation', 'Evaporation'],
    ['How does the Sun\'s energy travel through space to Earth?', 'Radiation', 'Conduction', 'Convection', 'Condensation'],
    ['Which gas makes up most of Earth\'s atmosphere?', 'Nitrogen', 'Oxygen', 'Carbon dioxide', 'Hydrogen'],
    ['What is an invasive species?', 'A species from somewhere else that harms its new ecosystem', 'A species with only a few members left in the whole world', 'Any predator that is larger than the animals it hunts', 'A species that no longer exists anywhere on Earth'],
    ['An ecosystem with high biodiversity has:', 'many different species', 'one very large species', 'no predators', 'only plants'],
    ['Which of these is a greenhouse gas?', 'Carbon dioxide', 'Nitrogen', 'Oxygen', 'Argon'],
    ['A tick feeds on a dog\'s blood, which harms the dog. What is this relationship?', 'Parasitism', 'Mutualism', 'Commensalism', 'Competition'],
    ['How do ocean currents affect climate?', 'They move warm and cold water around the planet.', 'They make the Sun\'s rays stronger in some places.', 'They stop the wind from blowing over land.', 'They change how many hours are in a day.'],
  ]);
  add('science', 'G7', [
    ['Which cell part controls what goes in and out of the cell?', 'Cell membrane', 'Nucleus', 'Ribosome', 'Mitochondrion'],
    ['Which list goes from smallest to largest?', 'Cell, tissue, organ, organ system', 'Tissue, cell, organ system, organ', 'Organ, organ system, tissue, cell', 'Cell, organ, tissue, organ system'],
    ['Where is most of a plant cell\'s DNA found?', 'Nucleus', 'Vacuole', 'Cell wall', 'Cell membrane'],
    ['Which part is found in plant cells but NOT in animal cells?', 'Cell wall', 'Nucleus', 'Cell membrane', 'Mitochondria'],
    ['Which particle in an atom has a positive charge?', 'Proton', 'Electron', 'Neutron', 'Molecule'],
    ['Compared with the particles in a solid, the particles in a gas:', 'are farther apart and move freely', 'are packed more tightly together', 'have stopped moving completely', 'are always much larger in size'],
    ['Which is the BEST evidence of a chemical reaction?', 'Bubbles form when vinegar is mixed with baking soda', 'Water in a pot starts to boil on a hot stove', 'A glass breaks into many small, sharp pieces', 'Salt disappears as it is stirred into water'],
    ['An organism has the genes Aa for a trait. It is:', 'heterozygous', 'homozygous dominant', 'homozygous recessive', 'purebred'],
    ['If you cross Aa × Aa, what is the chance an offspring is aa?', '25%', '50%', '75%', '0%'],
    ['In asexual reproduction, the offspring are usually:', 'genetically identical to the parent', 'a mix of genes from two parents', 'born with half of the parent\'s DNA', 'a different species from the parent'],
    ['Which body system breaks food down into nutrients?', 'Digestive', 'Skeletal', 'Respiratory', 'Muscular'],
    ['Which body system sends fast electrical signals through the body?', 'Nervous', 'Skeletal', 'Digestive', 'Respiratory'],
    ['Through which tiny openings do leaves take in carbon dioxide?', 'Stomata', 'Roots', 'Petals', 'Xylem'],
    ['How many atoms are in one molecule of CO₂?', '3', '2', '1', '4'],
    ['10 g of one substance reacts completely with 5 g of another. What is the total mass of the products?', '15 g', '5 g', '50 g', '2 g'],
  ]);
  add('science', 'G8', [
    ['A puck slides in a straight line at a constant speed. What is the net force on it?', 'Zero', 'A force in the direction it moves', 'A force opposite to its motion', 'A force equal to its weight'],
    ['Which object has the most inertia?', 'A loaded truck', 'A bicycle', 'A baseball', 'A feather'],
    ['Where does a roller coaster car have the most gravitational potential energy?', 'At the top of the highest hill', 'At the bottom of the first drop', 'Halfway down the highest hill', 'On the ground at the end of the ride'],
    ['The gravity between two objects gets weaker when:', 'they move farther apart', 'they move closer together', 'both of them gain mass', 'they both stop moving'],
    ['A sound wave\'s amplitude increases. The sound gets:', 'louder', 'higher in pitch', 'lower in pitch', 'quieter'],
    ['A wave has a frequency of 5 Hz and a wavelength of 2 m. What is its speed?', '10 m/s', '2.5 m/s', '7 m/s', '0.4 m/s'],
    ['What happens during a lunar eclipse?', 'Earth moves between the Sun and the Moon', 'The Moon moves between the Sun and Earth', 'The Sun moves between Earth and the Moon', 'The Moon moves to its farthest point from Earth'],
    ['Where does new ocean crust form?', 'At mid-ocean ridges', 'In deep ocean trenches', 'At the center of continents', 'Where rivers meet the sea'],
    ['Human arms, whale flippers, and bat wings have similar bones. This is evidence that they:', 'share a common ancestor', 'live in the same habitat', 'move in the same way', 'eat the same food'],
    ['A bike goes from 0 to 20 m/s in 4 seconds. What is its average acceleration?', '5 m/s²', '80 m/s²', '16 m/s²', '24 m/s²'],
    ['How can you make an electromagnet stronger?', 'Add more coils of wire', 'Take out the iron core', 'Use less electric current', 'Swap the iron core for plastic'],
    ['What happens when the north poles of two magnets are brought together?', 'They repel', 'They attract', 'Nothing happens', 'They lose their magnetism'],
    ['What must a population have for natural selection to happen?', 'Differences in inherited traits', 'Members that are all identical', 'Unlimited food and space', 'Members that choose to change'],
    ['Why does the Moon seem to change shape during the month?', 'We see different amounts of its sunlit half.', 'Earth\'s shadow covers different parts of it.', 'Clouds in space block different parts of it.', 'It gives off different amounts of its own light.'],
    ['What force keeps the planets in orbit around the Sun?', 'Gravity', 'Magnetism', 'Friction', 'Air pressure'],
  ]);
  add('science', 'HS', [
    ['Carbon has 6 protons. How many neutrons are in an atom of carbon-14?', '8', '6', '14', '20'],
    ['In DNA, which base pairs with adenine (A)?', 'Thymine', 'Cytosine', 'Guanine', 'Adenine'],
    ['In humans, meiosis in males produces:', 'four cells, each with half the chromosomes', 'two cells, each identical to the parent', 'four cells, each identical to the parent', 'one cell with twice the chromosomes'],
    ['Which element is a noble gas?', 'Neon', 'Nitrogen', 'Sodium', 'Chlorine'],
    ['What is the momentum of a 4 kg object moving at 5 m/s? (p = mv)', '20 kg·m/s', '1.25 kg·m/s', '9 kg·m/s', '50 kg·m/s'],
    ['Which pH is the most acidic?', '3', '7', '9', '12'],
    ['Where in a cell are proteins built?', 'Ribosomes', 'Lysosomes', 'Vacuoles', 'Cell wall'],
    ['A 12 V battery is connected to a 4 Ω resistor. What is the current? (V = IR)', '3 A', '48 A', '8 A', '0.33 A'],
    ['How do enzymes speed up reactions?', 'By lowering the activation energy', 'By raising the activation energy', 'By being used up as fuel', 'By adding heat to the cell'],
    ['An exothermic reaction:', 'releases heat', 'absorbs heat', 'has no energy change', 'happens only in living things'],
    ['Producers in an ecosystem hold 10,000 kcal. Using the 10% rule, how much reaches the secondary consumers?', '100 kcal', '1,000 kcal', '10 kcal', '9,000 kcal'],
    ['A 2 kg book sits on a shelf 5 m high. Using g = 10 m/s², what is its potential energy? (PE = mgh)', '100 J', '10 J', '50 J', '20 J'],
    ['Main-group elements in the same column of the periodic table (except helium) have the same number of:', 'valence electrons', 'neutrons', 'protons', 'electron shells'],
    ['An animal cell is placed in very salty water. What happens to it?', 'It loses water and shrinks.', 'It takes in water and swells.', 'Its size does not change.', 'It divides into two cells.'],
    ['A ball is dropped from rest. Ignoring air resistance and using g = 10 m/s², how fast is it going after 3 seconds?', '30 m/s', '13 m/s', '3.3 m/s', '90 m/s'],
  ]);

  passage('G5', 'Nora\'s class was building a bridge out of craft sticks. Her team\'s first bridge snapped under two books. Ben wanted to quit, but Nora studied the broken pieces. "It always cracks in the middle," she said. They added triangles of sticks under the center. The new bridge was not pretty, with glue dripping from every corner. When the teacher stacked nine books on it, though, the bridge did not even creak.', [
    ['How does Nora solve the problem?', 'She finds the weak spot and makes it stronger.', 'She asks the teacher to build a new bridge.', 'She uses lighter books for the second test.', 'She lets Ben do the work alone.'],
    ['What is the lesson of the story?', 'You can learn from something that fails.', 'Pretty things are always the strongest.', 'It is better to work alone.', 'Quit when a job gets hard.'],
    ['How are Nora and Ben different after the first bridge breaks?', 'Ben wants to give up, but Nora wants to know why it broke.', 'Nora wants to give up, but Ben wants to know why it broke.', 'Nora is angry, but Ben thinks it is funny.', 'Ben blames Nora, but Nora blames the glue.'],
    ['What does the last sentence show?', 'The new bridge is very strong.', 'The books are very light.', 'The teacher is upset.', 'The glue is still wet.'],
    ['Which sentence uses commas correctly?', 'We used sticks, glue, and tape.', 'We used, sticks glue and tape.', 'We used sticks glue, and, tape.', 'We, used sticks, glue and tape.'],
  ]);
  passage('G5', 'Many people think deserts are always hot, but that is not true. A desert is a place that gets very little rain or snow. Antarctica is covered in ice, yet most of it is a desert because so little snow falls there each year. The Gobi Desert in Asia can drop far below freezing in winter. What all deserts share is not heat. It is dryness, and the plants and animals that live there must find ways to save water.', [
    ['What is the main idea of the passage?', 'Deserts are defined by dryness, not heat.', 'Antarctica is the coldest place on Earth.', 'The Gobi Desert is in Asia.', 'Plants cannot live in deserts.'],
    ['Why does the author write about Antarctica?', 'To give an example of a cold desert', 'To explain how ice forms', 'To show that it rains a lot there', 'To tell readers to visit it'],
    ['According to the passage, what must desert animals do?', 'Find ways to save water', 'Move to warmer places', 'Sleep all winter', 'Eat only ice'],
    ['What does the word "share" mean in the passage?', 'have in common', 'give away', 'split into parts', 'take turns using'],
    ['Which word correctly completes the sentence? "Yesterday, we ___ a film about deserts."', 'saw', 'seen', 'see', 'sees'],
  ]);
  passage('G5', 'Grandpa\'s old radio sat on the kitchen shelf, silent as a stone. Nobody had used it in years. One stormy night the power went out, and every phone in the house soon ran out of battery. Grandpa smiled, put fresh batteries in the radio, and turned the dial. A calm voice filled the dark kitchen and told them the storm would pass by midnight. "Old," said Grandpa, patting the radio, "is not the same as useless."', [
    ['What does "silent as a stone" tell you about the radio?', 'It makes no sound at all.', 'It is made of rock.', 'It is very heavy.', 'It is broken into pieces.'],
    ['Why does the family need the radio?', 'The power is out and the phones are dead.', 'Grandpa wants to hear music.', 'The phones are too loud.', 'They want to sell it.'],
    ['What is the theme of the story?', 'Old things can still have value.', 'Storms are always dangerous.', 'Phones are better than radios.', 'Families should go to bed early.'],
    ['Why does Grandpa most likely smile?', 'He knows the radio will help.', 'He likes sitting in the dark.', 'He thinks the storm is over.', 'He wants a new phone.'],
    ['Which sentence shows the correct way to write what someone says?', '"The storm will pass," said Grandpa.', '"The storm will pass, said Grandpa."', 'The storm will pass," said Grandpa.', '"The storm will pass" Said grandpa.'],
  ]);

  passage('G6', 'On the first day at her new school, Priya ate lunch in the library. On the second day, she did the same. On the third day, the librarian set a chessboard on her table and said, "I need an opponent, and I\'m terrible at this." Priya won in twelve moves. The next day a boy named Cal was waiting at the board, and by Friday there were six kids and two boards. It was weeks later that Priya saw a dusty trophy in the librarian\'s office: State Chess Champion.', [
    ['What does the trophy reveal?', 'The librarian lost to Priya on purpose.', 'Priya had won a state contest.', 'Cal was the best player at school.', 'The librarian had never played chess.'],
    ['Why did the librarian most likely say, "I\'m terrible at this"?', 'To help Priya feel comfortable playing', 'To get out of playing the game', 'To make Priya feel sorry for Cal', 'To warn her that chess is boring'],
    ['Why does Priya eat in the library at first?', 'She is new and doesn\'t know anyone yet.', 'She is in trouble with a teacher.', 'She works for the librarian.', 'She wants to join the chess club.'],
    ['How does the number of players change during the week?', 'It grows', 'It shrinks', 'It stays the same', 'It drops to zero'],
    ['Which sentence uses an apostrophe correctly?', 'The librarian\'s trophy was dusty.', 'The librarians trophy\'s was dusty.', 'The librarian trophy was dusty\'s.', 'The librarians\' trophy wa\'s dusty.'],
  ]);
  passage('G6', 'Before refrigerators, people in cold regions harvested ice. In winter, workers cut huge blocks from frozen lakes using horse-drawn plows and long saws. The blocks were packed in sawdust, which slowed melting so well that some ice lasted through the summer. Ships even carried ice from New England to places as far away as India. When electric refrigerators became common in homes in the 1900s, the ice trade quickly faded.', [
    ['What is the passage mostly about?', 'How people cut, stored, and sold natural ice', 'How electric refrigerators are built', 'Why lakes freeze in the winter', 'What life was like in India'],
    ['What was the purpose of the sawdust?', 'To keep the ice from melting quickly', 'To make the ice easier to cut', 'To make the ice taste better', 'To feed the horses in winter'],
    ['What caused the ice trade to fade?', 'Electric refrigerators became common.', 'Lakes stopped freezing.', 'Ships stopped sailing.', 'Workers ran out of sawdust.'],
    ['How is the passage mainly organized?', 'In time order, from the trade\'s methods to its end', 'As a list of reasons to buy ice', 'As a debate between two sides', 'From the least to the most important fact'],
    ['Which sentence has correct subject-verb agreement?', 'The blocks of ice were heavy.', 'The blocks of ice was heavy.', 'The block of ice were heavy.', 'The blocks of ice is heavy.'],
  ]);
  passage('G6', 'Our school should turn the empty lot behind the gym into a garden. First, a garden would give science classes a place to study plants and insects up close. Second, the vegetables could be used in the cafeteria or given to families who need them. Some students say the lot should stay open for soccer, but the school already has two fields. An empty lot teaches us nothing. A garden could teach us something every day.', [
    ['What is the author\'s claim?', 'The empty lot should become a garden.', 'The school needs a third soccer field.', 'The cafeteria should serve new foods.', 'Science class should be longer.'],
    ['Which is a reason the author gives?', 'Science classes could study plants and insects there.', 'A garden costs less than a soccer field.', 'Students would get to miss class.', 'The gym is too small.'],
    ['How does the author answer students who want the lot for soccer?', 'By pointing out that the school already has two fields', 'By saying that soccer is dangerous', 'By offering to build a bigger lot', 'By agreeing with them'],
    ['What is the author\'s purpose?', 'To persuade', 'To entertain', 'To give directions', 'To tell a life story'],
    ['Which sentence is the most formal?', 'The garden would benefit many students.', 'The garden would be super awesome.', 'That garden\'s gonna be great!', 'Gardens are kinda cool, you know?'],
  ]);

  passage('G7', 'Sam practiced the speech in the mirror until he could say it without looking. But when he reached the stage, the words scattered like startled birds. He gripped the podium. In the third row, his little sister was mouthing something. It took him a moment to understand: it was his first line. She had heard him through the bedroom wall every night for two weeks. Sam took a breath and began.', [
    ['What does "the words scattered like startled birds" mean?', 'Sam suddenly forgot his speech.', 'Birds flew into the room.', 'Sam dropped his note cards.', 'The audience was shouting.'],
    ['How does Sam\'s sister help him?', 'She silently gives him his first line.', 'She gives the speech for him.', 'She tells the audience to clap.', 'She hands him a written copy.'],
    ['Why does the sister know the speech?', 'She overheard Sam practicing.', 'She wrote it for him.', 'She found it online.', 'She gave the same speech last year.'],
    ['What does the last sentence suggest about Sam?', 'He has calmed down enough to speak.', 'He has decided to leave the stage.', 'He is angry with his sister.', 'He is going to read from a page.'],
    ['Which sentence is a compound sentence?', 'Sam was nervous, but he gave the speech.', 'Sam gave the speech in front of everyone.', 'Because Sam was nervous, he paused.', 'Nervous and pale, Sam walked on stage.'],
  ]);
  passage('G7', 'In 1928, Alexander Fleming returned from vacation to find mold growing in one of his lab dishes. He noticed something strange: the bacteria near the mold had died. Fleming realized the mold was producing a substance that killed bacteria, and he named it penicillin. Turning the discovery into a medicine was another matter. It took more than a decade, and the work of scientists including Howard Florey and Ernst Chain, before penicillin could be made in large amounts. During World War II, it saved many thousands of lives.', [
    ['Which statement BEST gives the central idea?', 'An accidental discovery became a medicine through years of work by many people.', 'Alexander Fleming turned penicillin into a common medicine all by himself in 1928.', 'Scientists should leave their lab dishes out when they go away on vacation.', 'World War II was the reason that penicillin was first discovered.'],
    ['What did Fleming find strange about the mold?', 'The bacteria near it had died.', 'It had an unusual smell.', 'It had grown on his desk.', 'Another scientist pointed it out.'],
    ['"Turning the discovery into a medicine was another matter" suggests that this step was:', 'much harder', 'much quicker', 'not important', 'already done'],
    ['Why does the author mention Florey and Chain?', 'To show that others helped make penicillin usable', 'To argue that Fleming stole their idea', 'To name the first patients', 'To explain how mold grows'],
    ['Which sentence is written in the active voice?', 'Fleming noticed the mold.', 'The mold was noticed by Fleming.', 'The dish was left on the bench.', 'The medicine was made by scientists.'],
  ]);
  passage('G7', 'Some schools now ban phones for the entire day, not just during class. Supporters say lunchrooms get louder, in a good way, as students start talking to each other again. Opponents argue that parents need to reach their children in an emergency. That concern is real, but every school office has a phone, and during an emergency students are safer listening to their teachers than looking at a screen. A phone-free day is not a punishment. It is seven hours of being fully present.', [
    ['What is the author\'s position?', 'All-day phone bans are a good idea.', 'Phones should be allowed at lunch.', 'Parents should ban phones at home.', 'School offices need better phones.'],
    ['What does "louder, in a good way" suggest?', 'More noise means students are connecting.', 'Lunchrooms have become dangerous.', 'Students are breaking more rules.', 'Phones are ringing more often.'],
    ['How does the author treat the concern about emergencies?', 'Calls it real, then answers it', 'Calls it silly and moves on', 'Accepts it as the final word', 'Pretends no one has raised it'],
    ['Which statement, based on the passage, is an opinion?', 'A phone-free day is not a punishment.', 'Some schools ban phones all day.', 'Opponents argue that parents need to reach children.', 'Some bans cover more than class time.'],
    ['Which word has the most negative connotation?', 'nosy', 'curious', 'interested', 'attentive'],
  ]);

  passage('G8', 'My grandmother kept a jar of buttons on her windowsill. When I was small, I sorted them by color. When I was ten, I sorted them by size. The summer I turned thirteen, she took my hand out of the jar and began sorting them herself: the pearl one from her wedding dress, the brass one from my uncle\'s army coat, the green one from a sweater she wore the day she left her country. I had been sorting buttons for years. I had never once asked what they were.', [
    ['What do the buttons come to represent?', 'Memories from the family\'s past', 'Money that was saved over the years', 'The grandmother\'s love of sewing', 'Games the narrator played alone'],
    ['What does the narrator realize at the end?', 'They had missed the meaning of something familiar.', 'They had sorted the buttons incorrectly by color.', 'They no longer enjoyed visiting their grandmother.', 'They wanted to own the jar of buttons someday.'],
    ['How does the grandmother\'s way of sorting differ from the narrator\'s?', 'She sorts by story, not by appearance.', 'She sorts by price, not by size.', 'She sorts faster, but with more mistakes.', 'She sorts by color, not by shape.'],
    ['What is the effect of mentioning the narrator\'s age several times?', 'It shows that understanding comes with growing up.', 'It shows that the narrator is older than the grandmother.', 'It creates confusion about when events take place.', 'It proves that the jar was empty at first.'],
    ['In "To learn her stories was my goal," what is "To learn her stories"?', 'An infinitive phrase', 'A participial phrase', 'A prepositional phrase', 'An independent clause'],
  ]);
  passage('G8', 'In the 1800s, many cities lit their streets with gas lamps, and lamplighters walked their routes each evening with ladders and poles. When electric lights arrived, some people mourned the softer glow. Others complained that the new lights were harsh and unnatural. Yet few wanted to return to dark streets or to the fires that gas could cause. The pattern is familiar. We often miss what a new technology replaces, even as we refuse to give the new technology up.', [
    ['Which sentence BEST states the central idea?', 'People can miss an old technology while still preferring the new one.', 'Gas lamps were better than electric lights in almost every way.', 'Lamplighters had the most dangerous job of the 1800s.', 'Electric lights were rejected by most of the cities that tried them.'],
    ['As used in the passage, "mourned" means:', 'felt sad about losing', 'celebrated loudly', 'attended a funeral for', 'tried to repair'],
    ['What is the role of the sentence "The pattern is familiar"?', 'It moves from one example to a general idea.', 'It introduces a fact about lamplighters.', 'It disagrees with the sentence before it.', 'It ends the passage with a question.'],
    ['Which modern example BEST fits the author\'s pattern?', 'Missing paper maps but still using a phone to navigate', 'Refusing to buy a phone because it costs too much', 'Learning to ride a bike before learning to drive', 'Choosing candles for a birthday cake'],
    ['Which sentence uses the subjunctive mood correctly?', 'If I were a lamplighter, I would walk all night.', 'If I was a lamplighter, I will walk all night.', 'If I am a lamplighter, I would walked all night.', 'If I be a lamplighter, I walk all night.'],
  ]);
  passage('G8', 'Should students be paid for good grades? Programs that tried it have had mixed results. In some, paying students for specific actions, such as reading books, worked better than paying for test scores. One explanation is that students know how to read a book, but may not know how to raise a score. Critics raise a deeper worry: rewards may teach students to value the money instead of the learning. If schools do pay, they should reward the habits that students can control.', [
    ['What does the author recommend?', 'If schools pay, they should pay for habits students control.', 'Schools should pay students only for high test scores.', 'Schools should never spend money on students.', 'Students should decide how much they are paid.'],
    ['Why might paying for reading work better than paying for scores?', 'Students know exactly what to do to earn it.', 'Books cost less than tests.', 'Tests are always unfair.', 'Students dislike earning money.'],
    ['What is the critics\' "deeper worry"?', 'Students may care about money more than learning.', 'Schools may run out of books to read.', 'Teachers may want to be paid as well.', 'Test scores may become too high.'],
    ['Which information would BEST strengthen the author\'s argument?', 'A study where paying for homework habits improved learning', 'A survey showing that most students like having money', 'A list of the most popular books in school libraries', 'A quote from a student who dislikes tests'],
    ['Which sentence is punctuated correctly?', 'The results, however, were mixed.', 'The results however, were mixed.', 'The results, however were mixed.', 'The results; however, were mixed.'],
  ]);

  passage('HS', 'The town voted to save the old theater, and then it stopped going. For a month there were speeches, bake sales, and buttons that read KEEP THE LIGHTS ON. The lights stayed on. On opening night, the owner counted nineteen people in four hundred seats. "They loved the idea of it," she told me, folding the unsold programs into paper cranes. "Nobody mentioned that an idea doesn\'t buy popcorn." By spring there were four hundred cranes, one on every seat.', [
    ['What is the central irony of the passage?', 'People fought to save a theater they did not attend.', 'The owner disliked plays but ran a theater.', 'The town voted against something it loved.', 'The theater sold popcorn but no tickets.'],
    ['What do the paper cranes on the seats emphasize?', 'How empty the theater was', 'How wealthy the owner was', 'How popular the plays were', 'How crowded the town was'],
    ['"An idea doesn\'t buy popcorn" means that:', 'support in words is not the same as real support', 'the theater should have charged less for its snacks', 'people with good ideas rarely have much money', 'the owner regrets selling food at the theater'],
    ['The tone of the passage is BEST described as:', 'wry and sad', 'joyful and proud', 'angry and threatening', 'neutral and scientific'],
    ['Which sentence uses "whom" correctly?', 'The owner, whom I interviewed, folded a crane.', 'The owner, whom runs the theater, folded a crane.', 'Whom folded the cranes?', 'I know whom is in charge.'],
  ]);
  passage('HS', 'We are told to follow our passion, as if passion were a path already laid, waiting only to be found. The advice is kind but misleading. Interests are often built rather than discovered: people tend to grow fond of what they have practiced long enough to do well. The student who quits the violin after a month because it "isn\'t her passion" may have the order reversed. This is not an argument for misery or for never quitting. It is an argument for patience before the verdict.', [
    ['What is the author\'s central claim?', 'Passion often develops through practice, so it is worth being patient.', 'Everyone is born with one passion that must be found early.', 'Students should never quit an activity once they have begun it.', 'Music is the best way for young people to learn patience.'],
    ['What does "may have the order reversed" mean here?', 'Skill may need to come before passion.', 'The violin should be learned after piano.', 'She should have quit even sooner.', 'Passion should come before any practice.'],
    ['What is the purpose of "This is not an argument for misery or for never quitting"?', 'To head off a possible misreading of the claim', 'To admit that the main claim is wrong', 'To introduce a new topic about happiness', 'To give evidence from a scientific study'],
    ['In the last sentence, "verdict" refers to:', 'deciding whether something is your passion', 'a ruling made by a judge in court', 'a grade given by a violin teacher', 'choosing which violin to buy'],
    ['Which sentence is a run-on (comma splice)?', 'She practiced daily, she improved quickly.', 'She practiced daily, and she improved quickly.', 'Because she practiced daily, she improved.', 'She practiced daily; she improved quickly.'],
  ]);
  passage('HS', 'A map is an argument disguised as a picture. To flatten a round Earth, every mapmaker must distort something: shape, area, distance, or direction. The familiar Mercator projection, created in 1569, kept compass directions true for sailors, but it makes lands near the poles look enormous. Greenland appears about as large as Africa, though Africa is roughly fourteen times its size. The map is not lying, exactly. It is answering a sailor\'s question, and we have been using it to answer others.', [
    ['What does "an argument disguised as a picture" suggest?', 'Maps reflect choices about what matters.', 'Maps are drawn by people who argue.', 'Maps are less accurate than photographs.', 'Maps should include more written text.'],
    ['Why does the author compare Greenland and Africa?', 'To give a clear example of distorted area', 'To show that Greenland has been growing', 'To prove that sailors avoided Africa', 'To explain how compasses work'],
    ['What does the final sentence imply?', 'The map is misleading when it is used for purposes it wasn\'t made for.', 'Sailors asked mapmakers too many difficult questions about the oceans.', 'The Mercator map should be destroyed because it contains false information.', 'Modern maps no longer distort the shape or size of any land.'],
    ['The phrase "not lying, exactly" shows that the author is:', 'making a careful distinction', 'accusing the mapmaker of fraud', 'confused about the facts', 'joking about sailors'],
    ['Which revision is the most concise?', 'Every flat map distorts something.', 'Each and every flat map that exists distorts something.', 'It is a fact that every flat map distorts something.', 'Every map that is flat in shape distorts something or other.'],
  ]);
})();
