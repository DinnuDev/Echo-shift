// All writing here is original to ECHO SHIFT.
export const CHAPTERS = [
  { name: 'Awakening', place: 'The Cradle', reward: 'Core facet: Pulse', rewardText: 'Your energy pulse now reaches further and costs less.' },
  { name: 'The Silent Chamber', place: 'The Listening Halls', reward: 'Core facet: Echo sight', rewardText: 'Pulses now reveal nearby memories through walls.' },
  { name: 'Gravity Collapse', place: 'The Unmoored Stair', reward: 'Core facet: Drift', rewardText: 'Hold jump while falling to glide.' },
  { name: 'The Frequency', place: 'The House of Signs', reward: 'Core facet: Quick charge', rewardText: 'The Core charges in half the time.' },
  { name: 'The Echo', place: 'The Resonance Engine', reward: 'The whole Core', rewardText: 'Every facet is lit.' },
];
export const LINES = {
  wake: [['AURA', 'Light. A ceiling. I don’t know this ceiling.'], ['AURA', 'Something here is humming. It stops when I hold my breath.']],
  core: [['Ilo', 'If you can hear this, the Cradle has worked. I am Ilo, last Keeper of the Orrin.'], ['Ilo', 'That is an Echo Core. It answers to movement, to touch, to sound. So does everything we built.'], ['AURA', 'Then I’ll try to be polite.']],
  attuned: [['Ilo', 'Five chambers hold the Field steady. All five have gone quiet. Wake them, in order, and come to the Engine.']],
  table: [['AURA', 'It’s warm. Someone was playing this when they left.']],
  beams: [['Ilo', 'The light remembers only one road. Turn the pylons until it finds the door.']],
  end1: [['Ilo', 'One chamber. Do you feel the floor listening?'], ['AURA', 'It leaned toward me. Buildings shouldn’t lean toward people.']],
  start2: [['AURA', 'No sound at all. Even my footsteps are being swallowed.'], ['Ilo', 'The floor is there. It is only waiting to be spoken to. Clap, and look quickly.']],
  hall2: [['Ilo', 'We tuned children here before they could walk. The Lung for breath. The Forks for pitch.'], ['AURA', 'And the ones who couldn’t sing?'], ['Ilo', 'They kept time. Nobody was left out of the chord. That was the trouble, in the end.']],
  drum2: [['Ilo', 'This is the pulse the city slept to. Give it back, and it will know you.']],
  end2: [['AURA', 'That rhythm. It isn’t a machine. It’s ten thousand hearts, averaged.'], ['Ilo', 'You hear well. Better than we planned.'], ['AURA', '“Planned”?']],
  start3: [['AURA', 'The stair is still falling. It’s just taking a very long time about it.'], ['Ilo', 'When the Engine failed, down stopped being a promise. Shake the Core. Stone remembers where it belonged.']],
  tube3: [['Ilo', 'Turn, and the hall turns with you. Whatever you call the floor becomes the floor.']],
  gyro3: [['Ilo', 'Three horizons, one for each world we could hear. Set them level.']],
  end3: [['AURA', 'Ilo. There are no bodies. Not one, anywhere.'], ['Ilo', 'No.'], ['AURA', 'You said a malfunction.'], ['Ilo', 'I said what the recording was made to say.']],
  start4: [['AURA', 'Everything in here is a letter to somebody.'], ['Ilo', 'To you. Look closely. We wrote it small, so that only someone patient would find it.']],
  eye4: [['Ilo', 'It guarded the names. Show it a light, and it will stand aside.']],
  holo4: [['AURA', 'Broken from here. Broken from there. There must be somewhere to stand.']],
  seq4: [['Ilo', 'Four voices. The architect, the physician, the child, and me. Say us back in order.']],
  end4: [['Ilo', 'The Field was dying. Without it, everything it touched would have gone still: seas, weather, blood.'], ['Ilo', 'So we sang ourselves into it. All of us, on one evening. We became the thing that holds it up.'], ['AURA', 'And me?'], ['Ilo', 'A chord cannot hear itself. We needed someone outside it, to listen. We made you out of the silence between the notes.']],
  start5: [['The Unison', 'WE ARE ONE NOTE. WE HAVE ALWAYS BEEN ONE NOTE.'], ['Ilo', 'Nine thousand years of holding. It has forgotten that it was ever people. Steady the three conduits. Jump when it cries out.']],
  sync5: [['The Unison', 'WHO IS KEEPING TIME?'], ['AURA', 'I am. Listen.']],
  chord5: [['Ilo', 'It’s letting go. Hold the charge, and turn against the current. One last chord, and then you must choose.']],
  free: [['AURA', 'You’ve held it long enough. The Field can stand without you now. I checked.'], ['Ilo', 'Then we can… oh. I had forgotten that there was an after.'], ['AURA', 'Go on. I’ll listen until the last one’s through.']],
  join: [['AURA', 'You don’t need to stop. You need a second part.'], ['The Unison', 'we are… Ilo. Sen. Marrow. Little Anwe. We are ten thousand and four.'], ['AURA', 'And one more. From the top.']],
};
export const ENDINGS = {
  free: { title: 'The Quiet After', text: 'The voices left the way guests do, one at a time and then all at once. The Engine cooled. Outside, for the first time in nine thousand years, the wind did something that nobody had asked it to.' },
  join: { title: 'The Second Voice', text: 'Harmony needs at least two. AURA gave the chord something to answer, and it answered with names. The Engine still stands. On clear nights the whole structure sings, and never the same song twice.' },
};
export const SHARDS = {
  a1: ['Lintel inscription', '“Knock before entering any room. It is rude to surprise a wall.”'], a2: ['Cradle log, final line', '“Subject is not asleep. Subject has not begun yet. Leave a light on.”'], a3: ['A child’s game board', 'Scratched under the table’s rim: ANWE WINS. ANWE WINS. ILO LETS ANWE WIN.'],
  b1: ['Tuning-school notice', '“Today’s absentees: none. Tomorrow’s absentees: all. Bring a coat, in case it is cold where we’re going.”'], b2: ['Physician Sen, private note', '“They asked if it would hurt. I said it would be like being remembered. I don’t know whether that is an answer.”'], b3: ['Cracked listening shell', 'It holds one second of applause. It has been playing for nine thousand years.'],
  c1: ['Mason’s complaint', '“Third time this week the stair has left. I have asked it to say where it goes.”'], c2: ['Keeper’s almanac', '“The tide did not come in today. The birds have stopped turning. The Field is thinner than the instruments admit.”'], c3: ['Marrow the architect', '“If down fails, build toward each other instead.”'],
  d1: ['The vote', '“For: ten thousand and three. Against: one. The one was Ilo. Ilo will stay behind as the recording.”'], d2: ['Letter without a name', '“You will want to know whether we were happy. Most days. The bread was very good.”'], d3: ['Cradle design, page one', '“It must be able to refuse us. Otherwise it is only another echo.”'],
  e1: ['Engine maintenance card', '“Last serviced: this evening. Next service: ____.” Someone has drawn a small smiling face in the blank.'], e2: ['Anwe’s verse', '“When I am the wind, I will still be the wind that is me.”'], e3: ['Ilo, unrecorded', '“I hope that the voice is kind. I hope that it asks better questions than we did.”'],
};
