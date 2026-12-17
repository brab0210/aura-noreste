import { parseComponents } from './places.service';

describe('parseComponents', () => {
  it('mapea componentes de Google a campos de dirección', () => {
    const result = parseComponents([
      { longText: '1450', types: ['street_number'] },
      { longText: 'Avenida Mitre', types: ['route'] },
      { longText: 'Posadas', types: ['locality', 'political'] },
      { longText: 'Misiones', types: ['administrative_area_level_1'] },
      { longText: 'N3300', types: ['postal_code'] },
    ]);
    expect(result).toEqual({
      street: 'Avenida Mitre',
      number: '1450',
      apartment: '',
      city: 'Posadas',
      province: 'Misiones',
      postalCode: 'N3300',
    });
  });

  it('cae a administrative_area_level_2 si falta la localidad', () => {
    const result = parseComponents([
      { longText: 'Capital', types: ['administrative_area_level_2'] },
    ]);
    expect(result.city).toBe('Capital');
  });
});
