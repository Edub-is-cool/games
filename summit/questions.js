// Level Check question bank: 10 questions per level (160 total).
// Each attempt draws 5 per level, unseen ones first (see drawSet in app.js); passing a level = 4 of 5 correct.
// Math and science: the second batch is added to the level's `qs` pool at the bottom of this file.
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
