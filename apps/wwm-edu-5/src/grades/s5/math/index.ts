import type { Generator } from '../../../engine/types';
import * as wholeNumbers from './whole-numbers';
import * as addSub from './add-sub';
import * as mulDiv from './mul-div';
import * as mixedOperations from './mixed-operations';
import * as money from './money';
import * as fractions from './fractions';
import * as decimals from './decimals';
import * as percentages from './percentages';
import * as time from './time';
import * as measurement from './measurement';
import * as space from './space';
import * as coordinatesRatio from './coordinates-ratio';
import * as data from './data';

/** Standard 5 maths, in DSKP order. `meta.term` 1 = numbers and operations, 2 = the other strands. */
export const MATH_GENERATORS: Generator[] = [
  wholeNumbers, addSub, mulDiv, mixedOperations, money,
  fractions, decimals, percentages, time, measurement, space, coordinatesRatio, data,
];
