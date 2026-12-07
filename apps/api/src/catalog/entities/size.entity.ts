import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** Diccionario de talles del backoffice; la variante copia el nombre. */
@Entity('sizes')
export class Size {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  name: string;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  sortOrder: number;
}
