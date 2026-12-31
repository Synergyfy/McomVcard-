import { ApiProperty } from '@nestjs/swagger'
import { IsNotEmpty, IsString, MaxLength } from 'class-validator'

export class UnlockCardDto {
  @ApiProperty({ example: '123456', description: 'Passcode/PIN configured on CardAccess' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string
}
