//! The colour-blind filter (`a11y.cblind`): a correction of the game's colours, not a
//! simulation. Daltonization (Fidaner, Lin, Ozguven 2005): what a viewer with the deficiency
//! cannot see (original − simulated) is moved onto the channels they can see. The simulation is
//! Machado, Oliveira, Fernandes 2009 at full severity. Everything folds into one 3×3 matrix per
//! option, applied to the sRGB-encoded colour as the last step of both video paths: the native
//! renderer takes it in a uniform, the webview canvas from the generated `colour-blind.json`
//! (`contract.rs`). Pure.

use crate::settings::keys::{self, Reader};
use crate::settings::Value;

/// A 3×3 colour matrix, by rows: `out[i]` is the sum of `matrix[i][k] * in[k]`.
pub type Matrix = [[f64; 3]; 3];

/// The matrix that leaves every colour as it is.
pub const IDENTITY: Matrix = [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0], [0.0, 0.0, 1.0]];

/// The deficiency the colours are corrected for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ColourBlind {
    Protan,
    Deutan,
    Tritan,
}

impl ColourBlind {
    pub const ALL: [ColourBlind; 3] = [
        ColourBlind::Protan,
        ColourBlind::Deutan,
        ColourBlind::Tritan,
    ];

    /// Its `a11y.cblind` option id.
    pub fn id(self) -> &'static str {
        match self {
            ColourBlind::Protan => "protan",
            ColourBlind::Deutan => "deutan",
            ColourBlind::Tritan => "tritan",
        }
    }

    /// The filter the resolved `a11y.cblind` asks for; `None` for «none», a missing, mistyped
    /// or unknown value.
    pub fn from_settings(read: impl Fn(&str) -> Option<Value>) -> Option<Self> {
        let pick = Reader::new(read).text(keys::A11Y_COLOUR_BLIND);
        Self::ALL.into_iter().find(|f| f.id() == pick)
    }

    /// Machado et al. 2009, severity 1.0.
    fn simulation(self) -> Matrix {
        match self {
            ColourBlind::Protan => [
                [0.152286, 1.052583, -0.204868],
                [0.114503, 0.786281, 0.099216],
                [-0.003882, -0.048116, 1.051998],
            ],
            ColourBlind::Deutan => [
                [0.367322, 0.860646, -0.227968],
                [0.280085, 0.672501, 0.047413],
                [-0.01182, 0.04294, 0.968881],
            ],
            ColourBlind::Tritan => [
                [1.255528, -0.076749, -0.178779],
                [-0.078411, 0.930809, 0.147602],
                [0.004733, 0.691367, 0.3039],
            ],
        }
    }

    /// Where the lost information goes: red–green losses to green and blue, blue losses to red
    /// and green (the daltonize shift matrices).
    fn shift(self) -> Matrix {
        match self {
            ColourBlind::Protan | ColourBlind::Deutan => {
                [[0.0, 0.0, 0.0], [0.7, 1.0, 0.0], [0.7, 0.0, 1.0]]
            }
            ColourBlind::Tritan => [[1.0, 0.0, 0.7], [0.0, 1.0, 0.7], [0.0, 0.0, 0.0]],
        }
    }

    /// The correction matrix, I + Shift · (I − Simulation), to five decimals.
    pub fn correction(self) -> Matrix {
        let (simulation, shift) = (self.simulation(), self.shift());
        let mut out = IDENTITY;
        for (i, row) in out.iter_mut().enumerate() {
            for (j, cell) in row.iter_mut().enumerate() {
                let moved: f64 = (0..3)
                    .map(|k| shift[i][k] * (IDENTITY[k][j] - simulation[k][j]))
                    .sum();
                *cell = ((*cell + moved) * 100_000.0).round() / 100_000.0;
            }
        }
        out
    }
}

/// The matrix to draw the game with: the filter's correction, or [`IDENTITY`] without one.
pub fn matrix(filter: Option<ColourBlind>) -> Matrix {
    filter.map_or(IDENTITY, ColourBlind::correction)
}

#[cfg(test)]
mod tests {
    use super::{matrix, ColourBlind, Matrix, IDENTITY};
    use crate::settings::keys;
    use crate::settings::{Kind, Value};

    fn picked(value: Option<Value>) -> Option<ColourBlind> {
        ColourBlind::from_settings(|key| {
            assert_eq!(key, "a11y.cblind");
            value.clone()
        })
    }

    #[test]
    fn every_option_of_the_setting_is_none_or_a_filter() {
        let Kind::Choice { options, .. } = keys::A11Y_COLOUR_BLIND.entry().kind else {
            panic!("a11y.cblind is a choice");
        };
        let mut expected = vec!["none"];
        expected.extend(ColourBlind::ALL.iter().map(|f| f.id()));
        assert_eq!(options, expected.as_slice());
        for filter in ColourBlind::ALL {
            assert_eq!(picked(Some(Value::Text(filter.id().into()))), Some(filter));
        }
    }

    #[test]
    fn off_missing_or_unknown_is_the_identity() {
        for value in [
            None,
            Some(Value::Text("none".into())),
            Some(Value::Text("mono".into())),
            Some(Value::Int(1)),
        ] {
            assert_eq!(picked(value.clone()), None, "{value:?}");
        }
        assert_eq!(matrix(None), IDENTITY);
    }

    fn close(a: Matrix, b: Matrix) -> bool {
        a.iter()
            .flatten()
            .zip(b.iter().flatten())
            .all(|(x, y)| (x - y).abs() < 1.5e-5)
    }

    #[test]
    fn each_option_has_its_correction() {
        for (filter, expected) in [
            (
                ColourBlind::Protan,
                [
                    [1.0, 0.0, 0.0],
                    [0.4789, 0.47691, 0.04419],
                    [0.59728, -0.68869, 1.09141],
                ],
            ),
            (
                ColourBlind::Deutan,
                [
                    [1.0, 0.0, 0.0],
                    [0.16279, 0.72505, 0.11216],
                    [0.45469, -0.64539, 1.1907],
                ],
            ),
            (
                ColourBlind::Tritan,
                [
                    [0.74116, -0.40721, 0.66605],
                    [0.0751, 0.58523, 0.33967],
                    [0.0, 0.0, 1.0],
                ],
            ),
        ] {
            let got = matrix(Some(filter));
            assert!(close(got, expected), "{filter:?}: {got:?}");
        }
    }

    #[test]
    fn greys_stay_as_they_are() {
        for filter in ColourBlind::ALL {
            for row in filter.correction() {
                let sum: f64 = row.iter().sum();
                assert!((sum - 1.0).abs() < 1e-4, "{filter:?}: {row:?}");
            }
        }
    }
}
