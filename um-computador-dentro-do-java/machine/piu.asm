; PIU, o jogo desta palestra | PIU, the game of this talk
; Um cartucho de NES de verdade | A real NES cartridge

chick_x   = $10
chick_y   = $11
speed_y   = $12
seeds     = $13
buttons   = $14
previous  = $15
frame     = $16
seed_x    = $17
seed_y    = $18
facing    = $19
ready     = $1A
note      = $1B
note_time = $1C
random    = $1D
speed_low = $1E
y_low     = $1F
picture   = $20

reset:
    sei                 ; ninguém interrompe agora | nobody interrupts now
    cld
    ldx #$40
    stx $4017
    ldx #$FF
    txs                 ; a pilha começa no fim | the stack starts at the end
    inx
    stx $2000
    stx $2001
    stx $4010
    bit $2002
warm1:
    bit $2002           ; espera a tela esquentar | waits for the screen to warm up
    bpl warm1
    txa
clear:
    sta $0000,x         ; apaga a memória | clears the memory
    sta $0100,x
    sta $0300,x
    sta $0400,x
    sta $0500,x
    sta $0600,x
    sta $0700,x
    lda #$FF
    sta $0200,x
    lda #$00
    inx
    bne clear
warm2:
    bit $2002
    bpl warm2
    lda #$3F
    sta $2006
    lda #$00
    sta $2006
    ldx #$00
colors:
    lda palette,x       ; entrega as cores | hands over the colors
    sta $2007
    inx
    cpx #$20
    bne colors
    lda #$20
    sta $2006
    lda #$00
    sta $2006
    ldx #$00
scene1:
    lda scenery,x       ; desenha o cenário | draws the scenery
    sta $2007
    inx
    bne scene1
scene2:
    lda scenery+256,x
    sta $2007
    inx
    bne scene2
scene3:
    lda scenery+512,x
    sta $2007
    inx
    bne scene3
scene4:
    lda scenery+768,x
    sta $2007
    inx
    bne scene4
    lda #$38
    sta chick_x
    lda #$B0
    sta chick_y
    lda #$90
    sta seed_x
    lda #$90
    sta seed_y
    lda #$5A
    sta random
    lda #$0F
    sta $4015           ; liga o som | turns the sound on
    lda #$00
    sta $2005
    sta $2005
    lda #$90
    sta $2000           ; pede o aviso de cada quadro | asks to be told about each frame
    lda #$1E
    sta $2001           ; acende a tela | turns the screen on

main:
    lda ready           ; já é hora do próximo quadro? | is it time for the next frame?
    beq main            ; ainda não: pergunta de novo | not yet: ask again
    lda #$00
    sta ready
    jsr read_pad        ; lê o controle | reads the controller
    jsr walk            ; anda | walks
    jsr jump            ; pula e cai | jumps and falls
    jsr eat             ; come a semente | eats the seed
    jsr music           ; toca a música | plays the music
    jsr draw            ; monta a lista de figuras | builds the list of sprites
    jmp main            ; e começa tudo de novo | and starts all over again

read_pad:
    lda buttons
    sta previous        ; lembra o quadro anterior | remembers the previous frame
    lda #$01
    sta $4016           ; "controle, guarde os botões" | "controller, hold the buttons"
    lda #$00
    sta $4016
    ldx #$08            ; são oito botões | there are eight buttons
next_button:
    lda $4016           ; um botão por leitura | one button for each read
    lsr a               ; o bit cai no carry | the bit falls into the carry
    rol buttons         ; e entra no byte | and enters the byte
    dex
    bne next_button
    rts

walk:
    lda buttons
    and #$01            ; só o botão direita | only the right button
    beq not_right
    lda chick_x
    clc
SPEED_RIGHT = * + 1
    adc #$02            ; anda dois pontos | walks two dots
    cmp #$EC
    bcs not_right
    sta chick_x
    lda #$00
    sta facing
not_right:
    lda buttons
    and #$02            ; só o botão esquerda | only the left button
    beq not_left
    lda chick_x
    sec
SPEED_LEFT = * + 1
    sbc #$02
    cmp #$06
    bcc not_left
    sta chick_x
    lda #$40
    sta facing
not_left:
    rts

jump:
    lda chick_y
    cmp #$B0            ; está no chão? | is it on the ground?
    bne in_the_air
    lda buttons
    and #$80            ; só o botão A | only the A button
    beq jump_end
    lda previous
    and #$80            ; já estava apertado? | was it already pressed?
    bne jump_end
JUMP_FORCE = * + 1
    lda #$FB            ; -5: para cima | -5: upwards
    sta speed_y         ; o pulo é este número | the jump is this number
    lda #$00
    sta speed_low
    lda #$81
    sta $4000
    lda #$AB
    sta $4001
    lda #$C0
    sta $4002
    lda #$09
    sta $4003           ; piu! | tweet!
in_the_air:
    lda speed_low
    clc
GRAVITY = * + 1
    adc #$40            ; a gravidade é este número | gravity is this number
    sta speed_low
    lda speed_y
    adc #$00
    sta speed_y
    lda y_low
    clc
    adc speed_low
    sta y_low
    lda chick_y
    adc speed_y
    sta chick_y         ; mudou de altura na memória | the height changed in memory
    lda speed_y
    bmi rising
    lda chick_y
    cmp #$B0
    bcc jump_end
    lda #$B0            ; chegou no chão | reached the ground
    sta chick_y
    lda #$00
    sta speed_y
    sta y_low
jump_end:
    rts
rising:
    lda chick_y
    cmp #$C8
    bcs ceiling
    cmp #$10
    bcs jump_end
ceiling:
    lda #$10
    sta chick_y
    lda #$00
    sta speed_y
    rts

eat:
    lda random          ; um dado de oito bits | an eight bit die
    asl a
    bcc no_mix
    eor #$1D
no_mix:
    sta random
    lda chick_x
    sec
    sbc seed_x
    clc
    adc #$0C
    cmp #$14
    bcs eat_end
    lda chick_y
    sec
    sbc seed_y
    clc
    adc #$0E
    cmp #$16
    bcs eat_end
    inc seeds           ; mais uma semente | one more seed
    lda random
    and #$7F
    clc
    adc #$40
    sta seed_x
    lda random
    and #$03
    tax
    lda heights,x
    sta seed_y
    lda #$04
    sta $400C
    lda #$05
    sta $400E
    lda #$18
    sta $400F
eat_end:
    rts

music:
    lda note_time
    beq next_note
    dec note_time
    rts
next_note:
    lda #$08
    sta note_time
    ldx note
    lda melody,x        ; qual é a nota? | which note is it?
    beq no_melody
    tay
    lda #$84
    sta $4004
    lda #$08
    sta $4005
    lda note_low,y
    sta $4006
    lda note_high,y
    ora #$08
    sta $4007
no_melody:
    lda bass,x
    beq no_bass
    tay
    lda #$14
    sta $4008
    lda note_low,y
    sta $400A
    lda note_high,y
    ora #$08
    sta $400B
no_bass:
    inx
    txa
    and #$3F
    sta note
    rts

draw:
    ldy #$00            ; figura parada | standing picture
    lda chick_y
    cmp #$B0
    beq grounded
    ldy #$08            ; figura pulando | jumping picture
    bne chosen
grounded:
    lda buttons
    and #$03
    beq chosen
    lda frame
    and #$08
    beq chosen
    ldy #$04            ; figura andando | walking picture
chosen:
    sty picture
    ldx #$00
    ldy #$00
part:
    lda part_y,x
    clc
    adc chick_y
    sta $0200,y         ; altura | height
    iny
    txa
    bit facing
    bvc straight
    eor #$01
straight:
    clc
    adc picture
    sta $0200,y         ; desenho | drawing
    iny
    lda facing
    sta $0200,y         ; cor e lado | color and side
    iny
    lda part_x,x
    clc
    adc chick_x
    sta $0200,y         ; posição | position
    iny
    inx
    cpx #$04
    bne part
    lda frame
    lsr a
    lsr a
    lsr a
    lsr a
    and #$01
    clc
    adc seed_y
    sta $0210
    lda #$0C
    sta $0211
    lda #$01
    sta $0212
    lda seed_x
    sta $0213
    rts

heartbeat:
    pha                 ; a tela terminou: 60 vezes por segundo | the screen is done: 60 times per second
    txa
    pha
    tya
    pha
    lda #$02
    sta $4014           ; copia as figuras para o vídeo | copies the sprites to the video chip
    bit $2002
    lda #$3F
    sta $2006
    lda #$00
    sta $2006
SKY_COLOR = * + 1
    lda #$21            ; a cor do céu é este número | the color of the sky is this number
    sta $2007
    lda #$20
    sta $2006
    lda #$5A
    sta $2006
    lda seeds
    ldx #$00
hundreds:
    cmp #$64
    bcc hundreds_done
    sbc #$64
    inx
    bne hundreds
hundreds_done:
    pha
    txa
    ora #$10
    sta $2007
    pla
    ldx #$00
tens:
    cmp #$0A
    bcc tens_done
    sbc #$0A
    inx
    bne tens
tens_done:
    pha
    txa
    ora #$10
    sta $2007
    pla
    ora #$10
    sta $2007
    lda #$00
    sta $2005
    sta $2005
    inc frame
    lda #$01
    sta ready           ; "pode calcular o próximo" | "you can compute the next one"
    pla
    tay
    pla
    tax
    pla
    rti

ignore:
    rti

part_x:
    .byte $00,$08,$00,$08
part_y:
    .byte $00,$00,$08,$08
heights:
    .byte $B4,$9C,$90,$84
