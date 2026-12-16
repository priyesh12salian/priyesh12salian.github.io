// Built-in exercise library for the gym page, grouped by muscle.
// Equipment codes: bb barbell, db dumbbell, mc machine, cb cable, bw bodyweight.
export const EQUIP = { bb: 'Barbell', db: 'Dumbbell', mc: 'Machine', cb: 'Cable', bw: 'Bodyweight' };

const LIB = {
  Chest: [
    ['Barbell Bench Press', 'bb'], ['Incline Barbell Bench Press', 'bb'], ['Decline Barbell Bench Press', 'bb'],
    ['Dumbbell Bench Press', 'db'], ['Incline Dumbbell Press', 'db'], ['Dumbbell Fly', 'db'], ['Incline Dumbbell Fly', 'db'], ['Dumbbell Pullover', 'db'],
    ['Machine Chest Press', 'mc'], ['Incline Machine Press', 'mc'], ['Pec Deck Fly', 'mc'], ['Smith Machine Bench Press', 'mc'],
    ['Cable Crossover', 'cb'], ['Low-to-High Cable Fly', 'cb'], ['High-to-Low Cable Fly', 'cb'],
    ['Push-Up', 'bw'], ['Incline Push-Up', 'bw'], ['Decline Push-Up', 'bw'], ['Chest Dip', 'bw']
  ],
  Back: [
    ['Deadlift', 'bb'], ['Barbell Bent-Over Row', 'bb'], ['T-Bar Row', 'bb'], ['Rack Pull', 'bb'],
    ['Single-Arm Dumbbell Row', 'db'], ['Chest-Supported Dumbbell Row', 'db'],
    ['Machine Row', 'mc'], ['Assisted Pull-Up', 'mc'], ['Machine Back Extension', 'mc'],
    ['Lat Pulldown', 'cb'], ['Close-Grip Lat Pulldown', 'cb'], ['Seated Cable Row', 'cb'], ['Straight-Arm Pulldown', 'cb'],
    ['Pull-Up', 'bw'], ['Chin-Up', 'bw'], ['Inverted Row', 'bw'], ['Back Extension', 'bw']
  ],
  Shoulders: [
    ['Overhead Press', 'bb'], ['Barbell Upright Row', 'bb'], ['Barbell Shrug', 'bb'],
    ['Seated Dumbbell Shoulder Press', 'db'], ['Arnold Press', 'db'], ['Dumbbell Lateral Raise', 'db'], ['Dumbbell Front Raise', 'db'], ['Dumbbell Rear Delt Fly', 'db'], ['Dumbbell Shrug', 'db'],
    ['Machine Shoulder Press', 'mc'], ['Reverse Pec Deck', 'mc'], ['Machine Lateral Raise', 'mc'],
    ['Cable Lateral Raise', 'cb'], ['Face Pull', 'cb'],
    ['Pike Push-Up', 'bw']
  ],
  Biceps: [
    ['Barbell Curl', 'bb'], ['EZ-Bar Curl', 'bb'], ['EZ-Bar Preacher Curl', 'bb'],
    ['Dumbbell Curl', 'db'], ['Hammer Curl', 'db'], ['Incline Dumbbell Curl', 'db'], ['Concentration Curl', 'db'],
    ['Machine Preacher Curl', 'mc'],
    ['Cable Curl', 'cb'], ['Rope Hammer Curl', 'cb']
  ],
  Triceps: [
    ['Close-Grip Bench Press', 'bb'], ['Skull Crusher', 'bb'],
    ['Dumbbell Overhead Triceps Extension', 'db'], ['Dumbbell Kickback', 'db'],
    ['Machine Triceps Dip', 'mc'],
    ['Triceps Pushdown', 'cb'], ['Rope Pushdown', 'cb'], ['Overhead Cable Extension', 'cb'],
    ['Triceps Dip', 'bw'], ['Bench Dip', 'bw'], ['Diamond Push-Up', 'bw']
  ],
  Forearms: [
    ['Barbell Wrist Curl', 'bb'], ['Reverse Barbell Curl', 'bb'],
    ['Dumbbell Wrist Curl', 'db'], ['Farmer\'s Carry', 'db'],
    ['Dead Hang', 'bw']
  ],
  Legs: [
    ['Back Squat', 'bb'], ['Front Squat', 'bb'], ['Romanian Deadlift', 'bb'], ['Barbell Hip Thrust', 'bb'], ['Barbell Lunge', 'bb'],
    ['Goblet Squat', 'db'], ['Dumbbell Lunge', 'db'], ['Bulgarian Split Squat', 'db'], ['Dumbbell Romanian Deadlift', 'db'], ['Dumbbell Step-Up', 'db'],
    ['Leg Press', 'mc'], ['Hack Squat', 'mc'], ['Smith Machine Squat', 'mc'], ['Leg Extension', 'mc'], ['Lying Leg Curl', 'mc'], ['Seated Leg Curl', 'mc'],
    ['Hip Abductor Machine', 'mc'], ['Hip Adductor Machine', 'mc'], ['Standing Calf Raise', 'mc'], ['Seated Calf Raise', 'mc'],
    ['Cable Pull-Through', 'cb'], ['Cable Glute Kickback', 'cb'],
    ['Bodyweight Squat', 'bw'], ['Walking Lunge', 'bw'], ['Glute Bridge', 'bw'], ['Single-Leg Calf Raise', 'bw']
  ],
  Core: [
    ['Weighted Sit-Up', 'db'], ['Dumbbell Side Bend', 'db'],
    ['Machine Crunch', 'mc'],
    ['Cable Crunch', 'cb'], ['Cable Woodchop', 'cb'],
    ['Plank', 'bw'], ['Side Plank', 'bw'], ['Crunch', 'bw'], ['Bicycle Crunch', 'bw'], ['Hanging Leg Raise', 'bw'],
    ['Lying Leg Raise', 'bw'], ['Russian Twist', 'bw'], ['Mountain Climber', 'bw'], ['Ab Wheel Rollout', 'bw']
  ]
};

export const MUSCLES = Object.keys(LIB);
export const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const EXERCISES = MUSCLES.flatMap(m => LIB[m].map(([name, equip]) => ({ id: slug(name), name, muscle: m, equip })));
