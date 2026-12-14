import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator'
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger'

export class CreateFamilyInvitationDto {
  @ApiProperty({ example: 'Jane Doe' })
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  name!: string

  @ApiProperty({ example: 'jane@example.com' })
  @IsEmail()
  @MaxLength(255)
  email!: string

  @ApiPropertyOptional({ example: '+447700900123' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  phone?: string

  @ApiProperty({ example: 'Sister' })
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  relationship!: string

  @ApiPropertyOptional({ enum: ['Family', 'Friend'], example: 'Family' })
  @IsOptional()
  @IsIn(['Family', 'Friend'])
  kind?: 'Family' | 'Friend'
}
