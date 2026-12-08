import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";

export enum EstadoRecibo {
  EMITIDO = "EMITIDO",
  ANULADO = "ANULADO",
}

export interface ItemRecibo {
  descripcion: string;
  tallaODetalle: string;
  cantidad: number;
  precioUnitario: number;
  subtotal: number;
}

@Entity("recibos_digitales")
export class ReciboDigital {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "numero_recibo", type: "varchar", length: 20, unique: true })
  numeroRecibo: string;

  @Column({ name: "fecha_emision", type: "date" })
  fechaEmision: string;

  @Column({ name: "nombre_receptor", type: "varchar", length: 200 })
  nombreReceptor: string;

  @Column({
    name: "documento_receptor",
    type: "varchar",
    length: 50,
    nullable: true,
  })
  documentoReceptor: string | null;

  @Column({
    name: "telefono_receptor",
    type: "varchar",
    length: 50,
    nullable: true,
  })
  telefonoReceptor: string | null;

  @Column({ name: "nombre_entrega", type: "varchar", length: 200 })
  nombreEntrega: string;

  @Column({ type: "jsonb", default: () => "'[]'::jsonb" })
  items: ItemRecibo[];

  @Column({
    name: "total_bs",
    type: "decimal",
    precision: 10,
    scale: 2,
    default: 0,
    transformer: {
      to: (valor: number): number => valor,
      from: (valor: string | number): number => Number(valor),
    },
  })
  totalBs: number;

  @Column({ type: "text", nullable: true })
  observaciones: string | null;

  @Column({ type: "varchar", length: 20, default: EstadoRecibo.EMITIDO })
  estado: EstadoRecibo;

  @Column({ name: "creado_por_usuario_id", type: "uuid", nullable: true })
  creadoPorUsuarioId: string | null;

  @Column({
    name: "creado_por_nombre",
    type: "varchar",
    length: 200,
    nullable: true,
  })
  creadoPorNombre: string | null;

  @CreateDateColumn({ name: "creado_en" })
  creadoEn: Date;

  @UpdateDateColumn({ name: "actualizado_en" })
  actualizadoEn: Date;
}
