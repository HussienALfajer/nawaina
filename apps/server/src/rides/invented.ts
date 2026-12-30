import { randomInt } from 'node:crypto';
import type { Kysely } from 'kysely';
import type { DB } from '../database/schema.generated.ts';
import type { VehicleType } from '../prices/price.ts';

/** A drawn head and shoulders, so that no real face enters the repository. WebP. */
export const PHOTO =
  'UklGRs4EAABXRUJQVlA4WAoAAAAgAAAA/wAA/wAASUNDUMgBAAAAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADZWUDgg4AIAADAjAJ0BKgABAAE+nU6kTKWlI6IlWMggsBOJaW7hdVEI813zfZ12inZbKs/o48SZAq0Hnu2iDb2MfaIrH2iKx9oisfaIrH2iKx9oisfaIq4p/DxlysA6MrJ9DSxtoNbsY+wWr8ckftXNhOiLSqZ6z/aIq29QA+q2Z1V8Q6YJKS8VwIP9Vu4vvdjH2D2b82Jck9jUd75TVx1jGtc2+NlBozP3EDKMrV1ysVkqYICSnhZL8wNrpDpKIhsUpggI8IJ/xrGozP2Ey568bjyGU6avGca3ytoif6PTQIyZ+e8grSGSVcmDBpggF8748zZg7+Q8LI2jmQxtARbUHB5XNKuBnY0Vx1yf9w9Sai/0Gt2MwbOOQHDwCL/MWUuxj7QFU1kgucgAAP7+4rT8Rho0w8gAAAOeysFfGK3Gk6KS9W0jdQuc+2u1+0OThSdWKrElHndk4dNJxHZ7gksIZQcsH0tZKgHPKTVEK2cn9zEhQGZ/qj56tEVRLDUWgmyGlg7IHlAsZ/X1MtwXS1/uN2onHPsIIm2tuuCbVwkMwIiaNv8WXXXuylK22pvzC1V/JeyM+t2H9Tnea1dKQy65OerEgPVYtLocfhMHcrmWW8K3c+fitpEfyDBHZf2CsKG97Ov5vaz6G8aiFrmaM5bpfyy9ZRQTYmIBsH283IlZLyzmnW++frrlsSGzY8gZgUgYv0GWrkQ2kw0wa1b+JEQeY0zTeVCypSZS6tsspaJ7mcTwg3lLW6ycTBmfCIULypJ43fUhYrpvkvANCgx9WLYAMro5Ny0MdPOCoeASPCkqHY+8XH03OPLPkDI3c94nlJkVNTZI9hldm8HiWxb6DectscT0IN7pyuzvYHFlQ3HlsKuyqS4zC1gvHRXH977TUshDSpSXZ1cCbmywFSDwzZql0uq2KvPns5ioBDiQT+o/pH/n5TQ/S85dqpkVeVZ0Ks3i/NHO1onqIYRx2VYcfwwky5hr0oAAAAA=';

type NewCaptain = {
  number: string;
  firstName: string;
  lastName: string;
  type: VehicleType;
  model?: string | undefined;
  colour?: string | undefined;
  plate?: string | undefined;
};

/** For development only. Nothing, when the number belongs to a captain already. */
export async function addCaptain(
  db: Kysely<DB>,
  { number, firstName, lastName, type, model, colour, plate }: NewCaptain,
): Promise<string | undefined> {
  return db.transaction().execute(async (trx) => {
    const added = await trx
      .insertInto('captains')
      .values({
        ...{ number, first_name: firstName, last_name: lastName, vehicle_type: type },
        model: model ?? (type === 'taxi' ? 'كيا ريو' : 'هيونداي أفانتي'),
        colour: colour ?? (type === 'taxi' ? 'أصفر' : 'فضي'),
        plate: plate ?? `حلب ${String(randomInt(1_000_000)).padStart(6, '0')}`,
      })
      .onConflict((conflict) => conflict.column('number').doNothing())
      .returning('id')
      .executeTakeFirst();
    if (!added) return undefined;
    await trx
      .insertInto('photos')
      .values({ captain_id: added.id, picture: Buffer.from(PHOTO, 'base64') })
      .execute();
    return added.id;
  });
}
