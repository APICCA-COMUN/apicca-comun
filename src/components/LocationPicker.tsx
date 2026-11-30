// RF-9 (001), RNF-2 (001), RNF-10 (001) · Selector de ubicación del formulario: se maneja por coordenadas (sin
// necesidad del mapa), y el mapa, que se carga aparte, solo ayuda a marcar el punto. El punto exacto solo lo
// recibe quien es autora o facilitadora (`exact`); para las demás personas no existe en pantalla.
// RF-6 (002) · 6.1, 6.3: campos y avisos como bloques, radios con «choice» y botones como acciones secundarias.
// RF-1 (016), RNF-1 (016), D-T5 (016): sin `mayRaise` no se fija un punto, no se vuelve exacta ni se quita (esto último,
// Sin spec (decisión del 29-11-2026)); «Aproximada» sigue.
// RF-12 (019) · 12.1, D-T6 (019): latitud y longitud usan el campo del formulario, con la etiqueta encima.
// RF-5 (021) · 5.2, D-T14 (021): la zona la calcula el servidor; la vista previa de una aproximada no adelanta su centro.
// RF-12 (024) · 12.1, D-T16 (024): `zones` llega al mapa para que abra sobre los ápices que la persona ve.
import { Component, lazy, Suspense, useId, useState, type ComponentType, type ReactNode } from 'react';
import type { Visibility } from '../../shared/domain/apice';
import { DEFAULT_PRECISION, validateCoordinates, type Location, type Point, type Precision } from '../../shared/domain/location';
import { KEEP_LOCATION, resolveLocationDraft, typeCoordinates, type LocationDraft } from './locationDraft';
import { describeLocation, formatDegrees, PUBLIC_EXACT_NOTICE, ZONE_SIZE_TEXT } from './locationText';
import './LocationPicker.css';

/** Lo que el selector le pide a un mapa: pintar el punto actual y avisar dónde se hizo clic. */
export interface PointMapProps {
  point: Point | null;
  onPick: (point: Point) => void;
  /**
   * Centros de zona de los ápices que la persona ve (RF-12 (024) · 12.1, D-T16 (024)): sin punto, el mapa abre sobre ellos.
   * Nunca lleva el punto exacto de un ápice. Ausente o vacío: el mapa abre como siempre.
   */
  zones?: readonly Point[] | undefined;
}

const LazyPointMap = lazy(() => import('../map/PointPickerMap'));

interface LocationPickerProps {
  /** Ubicación de pantalla guardada; `null` si el ápice no tiene. */
  stored: Location | null;
  /** Punto exacto guardado. Solo se pasa a la autora y a la facilitación; `undefined` = no se puede leer. */
  exact?: Point | undefined;
  value: LocationDraft;
  onChange: (draft: LocationDraft) => void;
  /** Mensaje de las coordenadas escritas que no son válidas. */
  error?: string | undefined;
  /** Mapa para marcar el punto; `null` lo quita y deja solo las coordenadas. */
  map?: ComponentType<PointMapProps> | null | undefined;
  /** Si puede fijar un punto, volver exacta la ubicación o quitarla: solo la autora y la facilitación (RF-1 (016); Sin spec (decisión del 29-11-2026)). */
  mayRaise?: boolean | undefined;
  /** Centros de zona de los ápices visibles, para que el mapa abra sobre ellos (RF-12 (024) · 12.1). */
  zones?: readonly Point[] | undefined;
  /** Sin spec (análisis de seguridad del 29-11-2026), A6: visibilidad del Ápice; solo la edición la pasa (todo Ápice nuevo nace privado). */
  visibility?: Visibility | undefined;
}

class MapBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override componentDidCatch(error: Error): void {
    console.error('El mapa del selector falló', error);
  }

  override render(): ReactNode {
    if (this.state.failed) return <p role="alert" className="block">El mapa no cargó. Puedes escribir las coordenadas.</p>;
    return this.props.children;
  }
}

const PRECISION_OPTIONS: { value: Precision; label: string }[] = [
  { value: 'approximate', label: `Aproximada (${ZONE_SIZE_TEXT})` },
  { value: 'exact', label: 'Exacta (el punto marcado)' },
];

export function LocationPicker({ stored, exact, value, onChange, error, map = LazyPointMap, mayRaise = true, zones, visibility }: LocationPickerProps) {
  const id = useId();
  const [mapOpen, setMapOpen] = useState(false);

  const exactKnown: Point | undefined = exact ?? (stored?.precision === 'exact' ? stored : undefined);
  const hasLocation = value.mode === 'set' || (value.mode !== 'remove' && stored !== null);
  const canChangePrecision = hasLocation;
  // Sin permiso, «Exacta» solo se puede conservar si ya lo era (RF-1 (016)).
  const blocksOption = (option: Precision): boolean => !mayRaise && option === 'exact' && stored?.precision !== 'exact';
  const precision: Precision | undefined =
    value.mode === 'set' || value.mode === 'precision' ? value.precision : stored?.precision;

  // Sin spec (análisis de seguridad del 29-11-2026), A6: si el punto exacto queda en un Ápice público, cualquier visitante lo ve.
  const warnsPublicExact = hasLocation && visibility === 'public' && precision === 'exact';

  const typed = value.mode === 'set' ? resolveLocationDraft(value) : null;
  const typedPoint = typed?.ok && typed.value.mode === 'set' ? { lat: typed.value.lat, lng: typed.value.lng } : null;
  // Lo que verán las demás personas: el punto si es exacta; si no, la zona, que solo el servidor sabe calcular.
  const preview =
    typedPoint && value.mode === 'set'
      ? value.precision === 'exact'
        ? describeLocation({ ...typedPoint, precision: 'exact' })
        : `la ${ZONE_SIZE_TEXT} que contiene ese punto`
      : null;

  const choosePrecision = (next: Precision): void => {
    if (value.mode === 'set') onChange({ ...value, precision: next });
    else onChange(next === stored?.precision ? KEEP_LOCATION : { mode: 'precision', precision: next });
  };

  const pick = (point: Point): void => {
    const checked = validateCoordinates(point.lat, point.lng);
    if (!checked.ok) return;
    onChange({
      mode: 'set',
      lat: formatDegrees(checked.value.lat),
      lng: formatDegrees(checked.value.lng),
      precision: value.mode === 'precision' || value.mode === 'set' ? value.precision : DEFAULT_PRECISION,
    });
  };

  const PointMap = map;
  return (
    <fieldset>
      <legend>Ubicación</legend>
      {value.mode === 'remove' ? (
        <p>Se quitará la ubicación al guardar.</p>
      ) : preview ? (
        <p>{`Se mostrará: ${preview}`}</p>
      ) : (
        <p>{describeLocation(stored)}</p>
      )}
      {value.mode === 'precision' && <p>{`Al guardar, la precisión pasará a ${value.precision === 'exact' ? 'exacta' : 'aproximada'}.`}</p>}
      {exact !== undefined && stored?.precision === 'approximate' && value.mode !== 'remove' && (
        <p>{`Punto exacto: ${formatDegrees(exact.lat)}, ${formatDegrees(exact.lng)} (solo la autoría y la facilitación lo ven)`}</p>
      )}

      {/* Sin spec (QA de Agy del 29-11-2026): la región viva está siempre montada y solo cambia su texto, para que los lectores de
          pantalla anuncien el aviso al aparecer; vacía no ocupa espacio (LocationPicker.css). */}
      <p role="status" className="block location-picker__status">
        {warnsPublicExact ? PUBLIC_EXACT_NOTICE : ''}
      </p>
      {!mayRaise && <p className="block">Solo la autoría y la facilitación pueden fijar la ubicación, volverla exacta o quitarla.</p>}
      <div className="content-form__field">
        <label htmlFor={`${id}-lat`}>Latitud</label>
        <input
          id={`${id}-lat`}
          type="text"
          className="block"
          inputMode="decimal"
          value={value.mode === 'set' ? value.lat : ''}
          aria-invalid={error !== undefined}
          disabled={!mayRaise}
          onChange={(event) => onChange(typeCoordinates(value, { lat: event.target.value }))}
        />
      </div>
      <div className="content-form__field">
        <label htmlFor={`${id}-lng`}>Longitud</label>
        <input
          id={`${id}-lng`}
          type="text"
          className="block"
          inputMode="decimal"
          value={value.mode === 'set' ? value.lng : ''}
          aria-invalid={error !== undefined}
          disabled={!mayRaise}
          onChange={(event) => onChange(typeCoordinates(value, { lng: event.target.value }))}
        />
      </div>
      {error !== undefined && <p role="alert" className="block">{error}</p>}

      {hasLocation && (
        <div role="radiogroup" aria-label="Precisión" className="choice-group">
          {PRECISION_OPTIONS.map((option) => (
            <label key={option.value}>
              <input
                type="radio"
                className="choice"
                name={`${id}-precision`}
                checked={precision === option.value}
                disabled={!canChangePrecision || blocksOption(option.value)}
                onChange={() => choosePrecision(option.value)}
              />
              {option.label}
            </label>
          ))}
        </div>
      )}

      {/* QA celda 2 · 3: los botones contiguos van separados (`.button-group`, 12 px). */}
      <div className="button-group">
        {value.mode === 'remove' ? (
          <button type="button" className="block action-secondary" onClick={() => onChange(KEEP_LOCATION)}>
            Conservar ubicación
          </button>
        ) : (
          mayRaise &&
          (value.mode === 'set' || stored !== null) && (
            <button type="button" className="block action-secondary" onClick={() => onChange(stored !== null ? { mode: 'remove' } : KEEP_LOCATION)}>
              Quitar ubicación
            </button>
          )
        )}
        {PointMap !== null && (
          <button
            type="button"
            className="block action-secondary"
            aria-expanded={mapOpen}
            disabled={!mayRaise}
            onClick={() => setMapOpen(!mapOpen)}
          >
            Marcar en el mapa
          </button>
        )}
      </div>

      {PointMap !== null && (
        <>
          {mapOpen && (
            <MapBoundary>
              <Suspense fallback={<p role="status" className="block">Cargando el mapa…</p>}>
                <PointMap point={typedPoint ?? exactKnown ?? stored} onPick={pick} zones={zones} />
              </Suspense>
            </MapBoundary>
          )}
        </>
      )}
    </fieldset>
  );
}
