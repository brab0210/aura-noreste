import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** Diccionario de colores del backoffice; la variante copia nombre y código. */
@Entity('colors')
export class Color {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  name: string;

  @Column({ type: 'varchar', length: 10, nullable: true })
  code: string | null;
}
