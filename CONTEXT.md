# Practice activity

Practice activity records how a player uses Breezy Piano and what they play. It gives the AI coach continuity across practice and conversations.

## Language

**Practice activity**:
An ordered record of player note input and meaningful Breezy Piano actions.
_Avoid_: Session log, telemetry

**Performed note**:
A note the player enters through MIDI or the computer keyboard, with its pitch and timing.
_Avoid_: Playback note, selected note

**Note selection**:
A piano key the player toggles on screen while constructing or changing a voicing.
_Avoid_: Performed note

**Practice attempt**:
An explicitly bounded guided-practice run or song playback run.
_Avoid_: Inferred attempt

**Activity summary**:
A concise account of practice activity supplied privately to the AI coach.
_Avoid_: Chat message, transcript
