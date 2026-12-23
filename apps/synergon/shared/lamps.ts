// How a vehicle's lamps flash, by the signal words its parts carry (`lamp`): the two halves of a pair of blue lights in turn, twice a second.
// Who wants less movement on the screen sees both burn steadily. Pure: the seconds come from outside.
/** How strongly a lamp that is on glows: its lens dark, its lit colour times this. */
export const LAMP_ON = 1.6;
/** Whether a lamp that is switched on shines at this moment. `id`: its part, whose name ends in _left or _right where two flash in turn. */
export const shines = (id: string, lamp: string, seconds: number, calm = false) => lamp !== "blue" || calm || (seconds * 2 % 1 < .5) !== id.endsWith("_right");
