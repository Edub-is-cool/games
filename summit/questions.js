// Level Check question bank.
// Each level has 5 questions; passing a level = 4 of 5 correct.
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
